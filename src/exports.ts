// Finds what a module exports without a full parser. Whenever the source holds
// something this cannot read with certainty, `complete` is false and callers
// must fall back to `export *`, which misses no named export.

export type ModuleExports = {
  names: string[];
  types: string[];
  hasDefault: boolean;
  /** Name of the default export in its own file, if it has one. */
  defaultName?: string;
  complete: boolean;
};

const IDENTIFIER = "[\\p{ID_Start}_$][\\p{ID_Continue}$]*";
const ONLY_IDENTIFIER = new RegExp(`^${IDENTIFIER}$`, "u");
const NOT_A_NAME = new Set([
  "null",
  "true",
  "false",
  "undefined",
  "this",
  "extends",
  "implements"
]);

// Sticky, so they match at `lastIndex` without copying the rest of the source.
const STRING = /(['"])(?:\\[\s\S]|(?!\1)[^\\\n])*\1?/y;
const REGEX = /\/(?!>)(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y;

const matchLength = (pattern: RegExp, source: string, index: number) => {
  pattern.lastIndex = index;

  return pattern.exec(source)?.[0].length ?? 1;
};

/** Blanks comments, strings and regular expressions. Keeps length and line breaks. */
export const maskSource = (source: string) => {
  let masked = "";
  let closed = true;
  let index = 0;
  // Brace depths at which a `${` was opened.
  const templates: number[] = [];
  let depth = 0;

  const blank = (end: number) => {
    masked += source.slice(index, end).replace(/[^\n]/g, " ");
    index = end;
  };

  const blankTemplate = () => {
    let end = index + 1;

    while (end < source.length) {
      if (source[end] === "\\") {
        end += 2;
      } else if (source[end] === "`") {
        blank(end + 1);
        return;
      } else if (source.startsWith("${", end)) {
        templates.push(depth);
        blank(end + 2);
        return;
      } else {
        end += 1;
      }
    }

    closed = false;
    blank(source.length);
  };

  while (index < source.length) {
    const char = source[index];

    if (source.startsWith("//", index)) {
      const end = source.indexOf("\n", index);
      blank(end === -1 ? source.length : end);
    } else if (source.startsWith("/*", index)) {
      const end = source.indexOf("*/", index + 2);
      closed &&= end !== -1;
      blank(end === -1 ? source.length : end + 2);
    } else if (char === "'" || char === '"') {
      blank(index + matchLength(STRING, source, index));
    } else if (char === "`") {
      blankTemplate();
    } else if (char === "}" && templates.at(-1) === depth) {
      templates.pop();
      blankTemplate();
    } else if (
      char === "/" &&
      /(?:^|[=(,:;!&|?{[\n]|=>|\breturn)\s*$/.test(masked.slice(-40))
    ) {
      blank(index + matchLength(REGEX, source, index));
    } else {
      if (char === "{") {
        depth += 1;
      } else if (char === "}") {
        depth -= 1;
      }

      masked += char;
      index += 1;
    }
  }

  return { masked, closed: closed && templates.length === 0 };
};

/** Whether a `const`/`let`/`var` statement may declare more than one variable. */
const hasMoreDeclarators = (declaration: string) => {
  let depth = 0;

  for (let index = 0; index < declaration.length; index += 1) {
    const char = declaration[index];

    if ("([{".includes(char)) {
      depth += 1;
    } else if (")]}".includes(char)) {
      depth -= 1;
    } else if (depth === 0 && char === ";") {
      return false;
    } else if (
      depth === 0 &&
      char === "," &&
      /^,\s*(?:[[{]|[\p{ID_Continue}$]+\s*(?:[,;=:!\n]|$))/u.test(
        declaration.slice(index)
      )
    ) {
      return true;
    }
  }

  return false;
};

export const scanExports = (source: string): ModuleExports => {
  const { masked, closed } = maskSource(source);
  const names = new Set<string>();
  const types = new Set<string>();
  let hasDefault = false;
  let defaultName: string | undefined;

  const statements = [...masked.matchAll(/^export\b/gm)];
  // Hidden, indented or nested `export`s are not understood here.
  let complete =
    closed &&
    statements.length === [...source.matchAll(/^export\b/gm)].length &&
    statements.length === [...masked.matchAll(/\bexport\b/g)].length;

  const addList = (list: string, typeOnly: boolean) => {
    for (const entry of list.split(",").map((item) => item.trim())) {
      if (!entry) {
        continue;
      }

      const [, inlineType, local, alias] =
        /^(type\s+(?!as\b))?(\S+)(?:\s+as\s+(\S+))?$/.exec(entry) ?? [];
      const name = alias ?? local;

      if (!name || !ONLY_IDENTIFIER.test(name)) {
        complete = false;
      } else if (name === "default") {
        hasDefault = true;
        defaultName = ONLY_IDENTIFIER.test(local) ? local : undefined;
      } else if (
        typeOnly ||
        inlineType ||
        new RegExp(
          `^(?:declare\\s+)?(?:type|interface)\\s+${local.replaceAll("$", "\\$")}(?![\\p{ID_Continue}$])`,
          "mu"
        ).test(masked)
      ) {
        types.add(name);
      } else {
        names.add(name);
      }
    }
  };

  for (const { index } of statements) {
    const rest = masked.slice(index + "export".length).trimStart();
    const list = /^(type\s*)?\{([^{}]*)\}/.exec(rest);
    const type = new RegExp(
      `^(?:declare\\s+)?(?:type|interface)\\s+(${IDENTIFIER})`,
      "u"
    ).exec(rest);
    const declaration = new RegExp(
      `^(?:declare\\s+)?(?:(?:abstract\\s+)?class|(?:async\\s+)?function\\s*\\*?|(?:const\\s+)?enum)\\s*(?<=[\\s*])(${IDENTIFIER})`,
      "u"
    ).exec(rest);
    const variable = new RegExp(
      `^(?:declare\\s+)?(?:const|let|var)\\s+(${IDENTIFIER})`,
      "u"
    ).exec(rest);
    const namespace = new RegExp(`^\\*\\s*as\\s+(${IDENTIFIER})`, "u").exec(
      rest
    );

    if (/^default\b/.test(rest)) {
      const value = rest.slice("default".length);
      const name =
        new RegExp(
          `^\\s*(?:(?:abstract\\s+)?class|(?:async\\s+)?function\\s*\\*?|interface)\\s*(?<=[\\s*])(${IDENTIFIER})`,
          "u"
        ).exec(value) ??
        new RegExp(`^\\s*(${IDENTIFIER})[ \\t]*(?:;|\\n|$)`, "u").exec(value);

      hasDefault = true;
      defaultName = name && !NOT_A_NAME.has(name[1]) ? name[1] : undefined;
    } else if (list) {
      addList(list[2], Boolean(list[1]));
    } else if (type) {
      types.add(type[1]);
    } else if (declaration) {
      names.add(declaration[1]);
    } else if (variable) {
      names.add(variable[1]);
      complete &&= !hasMoreDeclarators(rest.slice(variable[0].length));
    } else if (namespace) {
      names.add(namespace[1]);
    } else {
      complete = false;
    }
  }

  return {
    names: [...names].sort(),
    types: [...types].filter((name) => !names.has(name)).sort(),
    hasDefault,
    defaultName: defaultName === "default" ? undefined : defaultName,
    complete
  };
};
