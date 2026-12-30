import * as assert from "node:assert/strict";
import { getBarrelFileName, renderBarrel } from "../barrel";

const listing = (files: string[], folders: string[] = []) => ({
  files,
  folders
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
