// Pure barrel logic. Must not import `vscode`, so it can be tested with plain mocha.

export type FolderListing = {
  files: string[];
  folders: string[];
};

const SOURCE_FILE = /\.[jt]sx?$/;
const EXCLUDED_FILE = /\.(?:d|test|spec)\.[jt]sx?$/;
const BARREL_FILE = /^index\.[jt]sx?$/;

// Matches `export * from './name'`, optionally commented out. Deeper paths,
// parent paths and packages are never generated here, so they do not match.
const STAR_EXPORT = /^\s*(\/\/\s*)?export \* from (['"])\.\/([^/'"]+)\2;?\s*$/;

export const isBarrelFile = (fileName: string) => BARREL_FILE.test(fileName);

const isExportable = (fileName: string) =>
  SOURCE_FILE.test(fileName) &&
  !EXCLUDED_FILE.test(fileName) &&
  !isBarrelFile(fileName);

/** Existing barrel if there is one, otherwise `index` with the most common source extension. */
export const getBarrelFileName = (files: string[]): string | undefined => {
  const existing = files.filter(isBarrelFile).sort()[0];

  if (existing) {
    return existing;
  }

  const counts = new Map<string, number>();

  for (const file of files.filter(isExportable)) {
    const extension = file.slice(file.lastIndexOf("."));
    counts.set(extension, (counts.get(extension) ?? 0) + 1);
  }

  const [mostCommon] = [...counts].sort(([, a], [, b]) => b - a);

  return mostCommon && `index${mostCommon[0]}`;
};

const getModuleNames = (files: string[]) => [
  ...new Set(
    files
      .filter(isExportable)
      .map((fileName) => fileName.replace(SOURCE_FILE, ""))
  )
];

const toStatement = (moduleName: string) => `export * from './${moduleName}';`;

/**
 * Returns the new barrel content. Only `export * from './name'` lines are
 * touched; everything else in an existing barrel stays where it is.
 */
export const renderBarrel = (
  existing: string,
  { files, folders }: FolderListing
): string => {
  const eol = existing.includes("\r\n") ? "\r\n" : "\n";
  const lines = existing.trim() ? existing.trim().split(/\r?\n/) : [];
  const pending = new Set(getModuleNames(files));
  const known = new Set([...pending, ...folders]);

  const output: string[] = [];
  let insertAt = -1;
  let onlyGenerated = true;

  for (const line of lines) {
    const [, commented, , moduleName] = STAR_EXPORT.exec(line) ?? [];

    if (!moduleName) {
      onlyGenerated = false;
      output.push(line);
    } else if (commented) {
      // A commented-out export is a deliberate opt-out: do not add it again.
      onlyGenerated = false;
      pending.delete(moduleName);
      output.push(line);
    } else if (known.has(moduleName)) {
      pending.delete(moduleName);
      output.push(toStatement(moduleName));
      insertAt = output.length;
    }
  }

  const added = [...pending].map(toStatement).sort();

  output.splice(insertAt === -1 ? output.length : insertAt, 0, ...added);

  if (onlyGenerated) {
    output.sort();
  }

  return output.length ? output.join(eol) + eol : "";
};
