// Pure barrel logic. Must not import `vscode`, so it can be tested with plain mocha.
import { type ModuleExports, maskSource, scanExports } from "./exports";

export type FolderListing = {
  files: string[];
  folders: string[];
};

export type Settings = {
  exclude: string[];
  excludeFolders: string[];
  quoteStyle: "single" | "double";
  semicolons: boolean;
  importExtension: "none" | "js";
  exportStyle: "star" | "named";
  exportDefaults: boolean;
  exportSubfolders: boolean;
};

export type BarrelInput = FolderListing & {
  /** Barrel file name of each subfolder that has one. */
  folderBarrels: Map<string, string>;
  readFile: (fileName: string) => string;
};

type Kind = "star" | "default" | "named" | "types";

type Statement = {
  kind: Kind;
  moduleName: string;
  text: string;
};

type Existing = Statement & {
  start: number;
  end: number;
  commented: boolean;
  names: string[];
  note: string;
};

const KINDS: Kind[] = ["star", "default", "named", "types"];
const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx"];
const SOURCE_FILE = /\.[jt]sx?$/;
const DECLARATION_FILE = /\.d\.ts$/;
const BARREL_FILE = /^index\.[jt]sx?$/;

// `export ... from './name'`, optionally commented out or with a trailing comment.
const STATEMENT =
  /^[ \t]*(\/\/[ \t]*)?export[ \t]+(type[ \t]+)?(?:\*|\{([^{}]*)\})[ \t]*from[ \t]*(['"])\.\/([^'"\n]+)\4[ \t]*;?[ \t]*(\/\/.*)?$/gm;

export const isBarrelFile = (fileName: string) => BARREL_FILE.test(fileName);

/** Supports `*`, `?` and `{a,b}`. Matches file names, not paths. */
export const matchesGlob = (fileName: string, glob: string) => {
  const pattern = glob
    .replace(/[.+^$()|[\]\\]/g, "\\$&")
    .replace(/\*+/g, ".*")
    .replace(/\?/g, ".")
    .replace(
      /\{([^{}]*)\}/g,
      (_, list: string) => `(?:${list.split(",").join("|")})`
    )
    .replace(/[{}]/g, "\\$&");

  return new RegExp(`^${pattern}$`).test(fileName);
};

export const isIgnoredFolder = (name: string, settings: Settings) =>
  name.startsWith(".") || settings.excludeFolders.includes(name);

const getExtension = (fileName: string) =>
  fileName.slice(fileName.lastIndexOf("."));

const getSourceFiles = (files: string[], settings: Settings) =>
  files.filter(
    (fileName) =>
      SOURCE_FILE.test(fileName) &&
      !DECLARATION_FILE.test(fileName) &&
      !isBarrelFile(fileName) &&
      !settings.exclude.some((glob) => matchesGlob(fileName, glob))
  );

const getExportedFolders = (
  { folders, folderBarrels }: BarrelInput,
  settings: Settings
) =>
  settings.exportSubfolders
    ? folders.filter(
        (name) => folderBarrels.has(name) && !isIgnoredFolder(name, settings)
      )
    : [];

/** Existing barrel if there is one, otherwise `index` with the most common source extension. */
export const getBarrelFileName = (
  input: BarrelInput,
  settings: Settings
): string | undefined => {
  const existing = input.files.filter(isBarrelFile).sort()[0];

  if (existing) {
    return existing;
  }

  const sources = getSourceFiles(input.files, settings);
  const candidates = sources.length
    ? sources
    : getExportedFolders(input, settings).flatMap(
        (name) => input.folderBarrels.get(name) ?? []
      );
  const counts = new Map<string, number>();

  for (const extension of candidates.map(getExtension)) {
    counts.set(extension, (counts.get(extension) ?? 0) + 1);
  }

  const [mostCommon] = [...counts].sort(([, a], [, b]) => b - a);

  return mostCommon && `index${mostCommon[0]}`;
};

const toIdentifier = (moduleName: string, pascalCase: boolean) => {
  const name = moduleName
    .replace(/[^\p{ID_Continue}$]+(.)?/gu, (_, next?: string) =>
      (next ?? "").toUpperCase()
    )
    .replace(/^(?![\p{ID_Start}_$])/u, "_");

  return pascalCase ? name.charAt(0).toUpperCase() + name.slice(1) : name;
};

const splitNames = (list: string) =>
  list
    .split(",")
    .map((name) => name.trim().replace(/\s+/g, " "))
    .filter(Boolean);

/** Same meaning gives the same text, however a formatter laid it out. */
const normalize = (text: string) =>
  text
    .trim()
    .replace(
      /\{([^{}]*)\}/,
      (_, list: string) => `{ ${splitNames(list).sort().join(", ")} }`
    );

const findStatements = (text: string, known: Set<string>): Existing[] => {
  const { masked } = maskSource(text);

  return [...text.matchAll(STATEMENT)].flatMap((match) => {
    const [raw, comment, type, list, , specifier, note = ""] = match;
    const commented = Boolean(comment);
    const names = splitNames(list ?? "");
    const position = match.index + raw.indexOf("export");
    const stem = specifier
      .replace(/\/index(?:\.jsx?)?$/, "")
      .replace(/\.jsx?$/, "");
    const moduleName = known.has(specifier) ? specifier : stem;

    if (
      // Inside a block comment, or a comment that only looks like a statement.
      (!commented && !masked.startsWith("export", position)) ||
      (commented && raw.includes("\n")) ||
      // Never generated here: `export type *`, deeper paths, other extensions.
      (type && list === undefined) ||
      moduleName.includes("/") ||
      /\.[cm]js$/.test(moduleName)
    ) {
      return [];
    }

    let kind: Kind = type ? "types" : "named";

    if (list === undefined) {
      kind = "star";
    } else if (
      !type &&
      names.length === 1 &&
      names[0].startsWith("default as ")
    ) {
      kind = "default";
    }

    return {
      kind,
      moduleName,
      text: raw,
      start: match.index,
      end: match.index + raw.length,
      commented,
      names,
      note
    };
  });
};

const isManaged = ({ kind, names }: Existing, settings: Settings) => {
  switch (kind) {
    case "star":
      return true;
    case "default":
      return settings.exportDefaults;
    default:
      // Aliases, inline types and comments are only ever written by hand.
      return (
        settings.exportStyle === "named" &&
        names.every((name) => /^[\p{ID_Continue}$]+$/u.test(name))
      );
  }
};

const compareStatements = (a: Statement, b: Statement) => {
  if (a.moduleName !== b.moduleName) {
    return a.moduleName < b.moduleName ? -1 : 1;
  }

  return KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind);
};

const getWantedStatements = (
  input: BarrelInput,
  settings: Settings,
  existing: Existing[],
  handWritten: ModuleExports
): Statement[] => {
  const quote = settings.quoteStyle === "double" ? '"' : "'";
  const end = settings.semicolons ? ";" : "";
  const withExtension = settings.importExtension === "js";
  const exportedByHand = new Set([...handWritten.names, ...handWritten.types]);
  const usedNames = new Set(exportedByHand);
  const statements: Statement[] = [];

  const isOptedOut = (moduleName: string, kind: Kind) =>
    existing.some(
      (statement) =>
        statement.commented &&
        statement.moduleName === moduleName &&
        (statement.kind === kind || statement.kind === "star")
    );

  const add = (
    kind: Kind,
    moduleName: string,
    what: string,
    suffix: string
  ) => {
    if (!isOptedOut(moduleName, kind)) {
      statements.push({
        kind,
        moduleName,
        text: `export ${what} from ${quote}./${moduleName}${suffix}${quote}${end}`
      });
    }
  };

  // `a.ts` wins over `a.js`: both are imported as `./a`.
  const sources = new Map<string, string>();

  for (const extension of EXTENSIONS) {
    for (const fileName of getSourceFiles(input.files, settings)) {
      const moduleName = fileName.replace(SOURCE_FILE, "");

      if (getExtension(fileName) === extension && !sources.has(moduleName)) {
        sources.set(moduleName, fileName);
      }
    }
  }

  const needsScan = settings.exportStyle === "named" || settings.exportDefaults;

  for (const moduleName of [...sources.keys()].sort()) {
    const fileName = sources.get(moduleName) as string;
    const suffix = withExtension
      ? getExtension(fileName).replace(/^\.tsx?$/, ".js")
      : "";
    const scanned = needsScan
      ? scanExports(input.readFile(fileName))
      : undefined;

    if (scanned?.complete && settings.exportStyle === "named") {
      const names = scanned.names.filter((name) => !exportedByHand.has(name));
      const types = scanned.types.filter((name) => !exportedByHand.has(name));

      if (names.length) {
        add("named", moduleName, `{ ${names.join(", ")} }`, suffix);
      }

      if (types.length) {
        add("types", moduleName, `type { ${types.join(", ")} }`, suffix);
      }
    } else {
      add("star", moduleName, "*", suffix);
    }

    const isDefaultExportedByHand = existing.some(
      (statement) =>
        !statement.commented &&
        statement.kind !== "default" &&
        statement.moduleName === moduleName &&
        statement.names.some((name) => name.startsWith("default as "))
    );

    if (
      !settings.exportDefaults ||
      !scanned?.hasDefault ||
      isDefaultExportedByHand
    ) {
      continue;
    }

    // An alias chosen by the user wins over a derived one.
    const alias = existing
      .find(
        (statement) =>
          !statement.commented &&
          statement.kind === "default" &&
          statement.moduleName === moduleName
      )
      ?.names[0].slice("default as ".length);
    const fallback = toIdentifier(moduleName, /x$/.test(fileName));
    const name =
      alias ??
      [scanned.defaultName, fallback].find(
        (candidate) => candidate && !usedNames.has(candidate)
      );

    // `export const a; export default a` already exports `a` by name.
    if (name && (alias || !scanned.names.includes(name))) {
      usedNames.add(name);
      add("default", moduleName, `{ default as ${name} }`, suffix);
    }
  }

  for (const folder of getExportedFolders(input, settings)) {
    if (!sources.has(folder)) {
      const barrel = input.folderBarrels.get(folder) as string;
      const extension = getExtension(barrel).replace(/^\.tsx?$/, ".js");

      add("star", folder, "*", withExtension ? `/index${extension}` : "");
    }
  }

  return statements.sort(compareStatements);
};

/**
 * Returns the new barrel content. Only statements this extension generates
 * under the current settings are touched; the rest stays where it is.
 */
export const renderBarrel = (
  existingContent: string,
  input: BarrelInput,
  settings: Settings
): string => {
  const eol = existingContent.includes("\r\n") ? "\r\n" : "\n";
  const text = existingContent.replaceAll("\r\n", "\n");
  const known = new Set([
    ...getSourceFiles(input.files, settings).map((fileName) =>
      fileName.replace(SOURCE_FILE, "")
    ),
    ...input.folders
  ]);
  const existing = findStatements(text, known);
  const managed = existing.filter(
    (statement) => !statement.commented && isManaged(statement, settings)
  );

  let handWritten = "";
  let position = 0;

  for (const { start, end } of managed) {
    handWritten += text.slice(position, start);
    position = end;
  }

  handWritten += text.slice(position);

  const wanted = getWantedStatements(
    input,
    settings,
    existing,
    scanExports(handWritten)
  );
  const keyOf = ({ kind, moduleName }: Statement) => `${kind}:${moduleName}`;
  const missing = new Map(
    wanted.map((statement) => [keyOf(statement), statement])
  );

  const kept: Statement[] = [];
  let output = "";
  let insertAt = -1;
  let changed = false;

  position = 0;

  for (const statement of managed) {
    const replacement = missing.get(keyOf(statement));
    // A folder exported by hand, while subfolder exports are off.
    const isFolder =
      statement.kind === "star" &&
      input.folders.includes(statement.moduleName) &&
      !wanted.some(({ moduleName }) => moduleName === statement.moduleName);
    let next: string | undefined = isFolder ? statement.text : undefined;

    if (replacement) {
      const candidate = statement.note
        ? `${replacement.text} ${statement.note}`
        : replacement.text;

      next =
        normalize(candidate) === normalize(statement.text)
          ? statement.text
          : candidate;
    }

    output += text.slice(position, statement.start);
    position = statement.end;
    changed ||= next !== statement.text;

    if (next === undefined) {
      // Remove the line break too, so no blank line is left behind.
      position += text[position] === "\n" ? 1 : 0;
    } else {
      missing.delete(keyOf(statement));
      kept.push({ ...statement, text: next });
      output += next;
      insertAt = output.length;
    }
  }

  if (!changed && !missing.size) {
    return existingContent;
  }

  output += text.slice(position);

  const added = [...missing.values()];
  const toText = (statements: Statement[]) =>
    statements.map((statement) => statement.text).join("\n");
  let result: string;

  if (!handWritten.trim()) {
    result = toText([...kept, ...added].sort(compareStatements));
  } else if (insertAt === -1) {
    result = [output.trimEnd(), toText(added)].filter(Boolean).join("\n");
  } else {
    result = [
      output.slice(0, insertAt),
      ...(added.length ? ["\n", toText(added)] : []),
      output.slice(insertAt)
    ].join("");
  }

  result = result.trim();

  return result ? `${result}\n`.replaceAll("\n", eol) : "";
};
