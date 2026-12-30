import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import * as barrel from "../barrel";

const { contributes } = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../../package.json"), "utf8")
);
const defaults = Object.fromEntries(
  Object.entries<{ default: unknown }>(
    contributes.configuration.properties
  ).map(([key, property]) => [key.replace("barrelify.", ""), property.default])
) as barrel.Settings;

const listing = (files: string[], folders: string[] = []) => ({
  files,
  folders,
  folderBarrels: new Map<string, string>(),
  readFile: (): string => {
    throw new Error("Files must not be read with the default settings");
  }
});

const getBarrelFileName = (files: string[]) =>
  barrel.getBarrelFileName(listing(files), defaults);

const renderBarrel = (
  existing: string,
  input: barrel.BarrelInput,
  settings: Partial<barrel.Settings> = {}
) => barrel.renderBarrel(existing, input, { ...defaults, ...settings });

const sources = (contents: Record<string, string>) => ({
  ...listing(Object.keys(contents)),
  readFile: (fileName: string) => contents[fileName]
});

describe("getBarrelFileName", () => {
  it("uses the most common source extension", () => {
    assert.equal(getBarrelFileName(["a.tsx", "b.tsx", "c.ts"]), "index.tsx");
  });

  it("ignores files that are not source files", () => {
    assert.equal(
      getBarrelFileName(["a.css", "b.css", "c.css", "d.ts"]),
      "index.ts"
    );
  });

  it("keeps using an existing barrel", () => {
    assert.equal(getBarrelFileName(["index.ts", "a.tsx", "b.tsx"]), "index.ts");
  });

  it("returns undefined when there is nothing to export", () => {
    assert.equal(getBarrelFileName(["README.md", "a.test.ts"]), undefined);
  });
});

describe("renderBarrel", () => {
  it("exports only source files, sorted", () => {
    const files = [
      "b.ts",
      "a.tsx",
      "a.test.tsx",
      "b.spec.ts",
      "types.d.ts",
      "styles.css",
      "data.json",
      "index.ts"
    ];

    assert.equal(
      renderBarrel("", listing(files)),
      "export * from './a';\nexport * from './b';\n"
    );
  });

  it("adds new files and removes deleted ones", () => {
    assert.equal(
      renderBarrel(
        "export * from './a';\nexport * from './gone';",
        listing(["a.ts", "b.ts"])
      ),
      "export * from './a';\nexport * from './b';\n"
    );
  });

  it("removes exports written for files that are not source files", () => {
    assert.equal(
      renderBarrel(
        "export * from './a';\nexport * from './styles.css';\n",
        listing(["a.ts", "styles.css"])
      ),
      "export * from './a';\n"
    );
  });

  it("leaves multi-line exports, imports and comments in place", () => {
    const existing = [
      "// Public API",
      "import './setup';",
      "export {",
      "  zebra,",
      "  apple",
      "} from './z';",
      "export * from './a';",
      "export const VERSION = 1;",
      ""
    ].join("\n");

    assert.equal(
      renderBarrel(existing, listing(["a.ts", "z.ts"])),
      existing.replace(
        "export * from './a';\n",
        "export * from './a';\nexport * from './z';\n"
      )
    );
  });

  it("keeps exports of folders, packages and deeper paths", () => {
    const existing =
      "export * from './a';\nexport * from './button';\nexport * from './x/y';\nexport * from 'pkg';\n";

    assert.equal(
      renderBarrel(existing, listing(["a.ts"], ["button"])),
      existing
    );
  });

  it("does not add a commented-out export again", () => {
    const existing = "// export * from './a';\nexport * from './b';\n";

    assert.equal(renderBarrel(existing, listing(["a.ts", "b.ts"])), existing);
  });

  it("keeps CRLF line endings", () => {
    assert.equal(
      renderBarrel(
        "export * from './a';\r\nexport * from './b';\r\n",
        listing(["a.ts", "b.ts", "c.ts"])
      ),
      "export * from './a';\r\nexport * from './b';\r\nexport * from './c';\r\n"
    );
  });

  it("is stable when run twice", () => {
    const folder = listing(["b.ts", "a.ts"]);
    const once = renderBarrel("", folder);

    assert.equal(renderBarrel(once, folder), once);
  });
});

describe("settings", () => {
  it("excludes files by glob", () => {
    assert.equal(
      renderBarrel("", listing(["a.ts", "a.stories.tsx", "b.mock.ts"]), {
        exclude: ["*.{stories,mock}.*"]
      }),
      "export * from './a';\n"
    );
  });

  it("restyles generated lines only", () => {
    assert.equal(
      renderBarrel(
        "import './setup';\nexport * from './a'; // keep\n",
        listing(["a.ts", "b.tsx", "c.jsx"]),
        { quoteStyle: "double", semicolons: false, importExtension: "js" }
      ),
      [
        "import './setup';",
        'export * from "./a.js" // keep',
        'export * from "./b.js"',
        'export * from "./c.jsx"',
        ""
      ].join("\n")
    );
  });

  it("goes back to paths without extension", () => {
    assert.equal(
      renderBarrel("export * from './a.js';\n", listing(["a.ts"])),
      "export * from './a';\n"
    );
  });

  it("handles file names that contain .js", () => {
    const existing = "export * from './chart.js';\n";

    assert.equal(renderBarrel(existing, listing(["chart.js.ts"])), existing);
  });
});

describe("exportSubfolders", () => {
  const input = {
    ...listing(["a.ts"], ["button", "empty", "dist", "a"]),
    folderBarrels: new Map([
      ["button", "index.tsx"],
      ["dist", "index.js"],
      ["a", "index.ts"]
    ])
  };

  it("exports subfolders that have a barrel", () => {
    assert.equal(
      renderBarrel("", input, { exportSubfolders: true }),
      "export * from './a';\nexport * from './button';\n"
    );
  });

  it("adds /index.js when extensions are on, and is stable", () => {
    const settings = { exportSubfolders: true, importExtension: "js" } as const;
    const once = renderBarrel("", input, settings);

    assert.equal(
      once,
      "export * from './a.js';\nexport * from './button/index.js';\n"
    );
    assert.equal(renderBarrel(once, input, settings), once);
  });

  it("names the barrel after subfolder barrels when there are no files", () => {
    assert.equal(
      barrel.getBarrelFileName(
        { ...input, files: [] },
        { ...defaults, exportSubfolders: true }
      ),
      "index.tsx"
    );
  });
});

describe("exportDefaults", () => {
  const settings = { exportDefaults: true };

  it("names defaults after the declaration, then the file", () => {
    assert.equal(
      renderBarrel(
        "",
        sources({
          "Button.tsx": "export default function Button() {}",
          "date-picker.tsx": "export default () => null;",
          "use-thing.ts": "export default (a) => a;",
          "none.ts": "export const a = 1;"
        }),
        settings
      ),
      [
        "export * from './Button';",
        "export { default as Button } from './Button';",
        "export * from './date-picker';",
        "export { default as DatePicker } from './date-picker';",
        "export * from './none';",
        "export * from './use-thing';",
        "export { default as useThing } from './use-thing';",
        ""
      ].join("\n")
    );
  });

  it("keeps an alias chosen by the user", () => {
    const existing =
      "export * from './a';\nexport { default as Mine } from './a';\n";

    assert.equal(
      renderBarrel(
        existing,
        sources({ "a.ts": "export default class A {}" }),
        settings
      ),
      existing
    );
  });

  it("does not export the same name twice", () => {
    assert.equal(
      renderBarrel(
        "",
        sources({
          "a.ts": "const config = 1;\nexport default config;",
          "b.ts": "const config = 2;\nexport default config;",
          "c.ts": "export const c = 3;\nexport default c;"
        }),
        settings
      ),
      [
        "export * from './a';",
        "export { default as config } from './a';",
        "export * from './b';",
        "export { default as b } from './b';",
        "export * from './c';",
        ""
      ].join("\n")
    );
  });

  it("leaves hand-written defaults alone when off", () => {
    const existing =
      "export * from './a';\nexport { default as A } from './a';\n";

    assert.equal(renderBarrel(existing, listing(["a.ts"])), existing);
  });
});

describe("exportStyle named", () => {
  const settings = { exportStyle: "named" } as const;

  it("lists values and types", () => {
    assert.equal(
      renderBarrel(
        "export * from './a';\n",
        sources({ "a.ts": "export const b = 1, x = 2;" }),
        settings
      ),
      "export * from './a';\n"
    );
    assert.equal(
      renderBarrel(
        "export * from './a';\n",
        sources({
          "a.ts":
            "export type T = 1;\nexport const b = 1;\nexport function a() {}\n"
        }),
        settings
      ),
      "export { a, b } from './a';\nexport type { T } from './a';\n"
    );
  });

  it("does not undo a formatter that wrapped a statement", () => {
    const existing = "export {\n  b,\n  a,\n} from './a';\n";
    const input = sources({
      "a.ts": "export const a = 1;\nexport const b = 1;"
    });

    assert.equal(renderBarrel(existing, input, settings), existing);
  });

  it("updates a wrapped statement when names change", () => {
    assert.equal(
      renderBarrel(
        "export {\n  a,\n  b\n} from './a';\n",
        sources({ "a.ts": "export const a = 1;\nexport const c = 1;" }),
        settings
      ),
      "export { a, c } from './a';\n"
    );
  });

  it("does not repeat names exported by hand", () => {
    const existing = "export { a as a, x as y } from './a';\n";

    assert.equal(
      renderBarrel(
        existing,
        sources({
          "a.ts": "export const a = 1;\nexport const x = 1;"
        }),
        settings
      ),
      `${existing}export { x } from './a';\n`
    );
  });

  it("opts a whole file out with a commented star", () => {
    const existing = "// export * from './a';\n";

    assert.equal(
      renderBarrel(
        existing,
        sources({ "a.ts": "export const a = 1;" }),
        settings
      ),
      existing
    );
  });
});
