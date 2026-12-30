import * as assert from "node:assert/strict";
import { scanExports } from "../exports";

const names = (source: string) => {
  const result = scanExports(source);

  assert.ok(result.complete, `not complete: ${source}`);

  return [result.names, result.types];
};

describe("scanExports", () => {
  it("finds declarations", () => {
    assert.deepEqual(
      names(
        [
          "export const a = <T, U>(x: Map<T, U>) => x;",
          "export let b: Record<string, number> = {};",
          "export async function c() {}",
          "export function* d() {}",
          "export abstract class E {}",
          "export const enum F { X, Y }",
          "export declare const g: number;",
          "export interface H {}",
          "export type I<T> = T;",
          "export * as ns from './ns';"
        ].join("\n")
      ),
      [
        ["E", "F", "a", "b", "c", "d", "g", "ns"],
        ["H", "I"]
      ]
    );
  });

  it("finds lists, aliases and local types", () => {
    assert.deepEqual(
      names(
        "interface Props {}\nconst a = 1;\nexport { a, a as b, type T, Props };\nexport type { U } from './u';"
      ),
      [
        ["a", "b"],
        ["Props", "T", "U"]
      ]
    );
  });

  it("is not confused by strings, comments, regexes, templates and JSX", () => {
    assert.deepEqual(
      names(
        [
          "// export const no1 = 1;",
          "const s = 'it\\'s /* ' + \"`\";",
          "const r = /[/'\"`]/g;",
          `const t = \`a \${ { b: \`}\` }.b } '\`;`,
          "export const View = () => (",
          "  <p {...props} title='x'>Don't <br /> stop</p>",
          ");",
          "export const after = 1;"
        ].join("\n")
      ),
      [["View", "after"], []]
    );
  });

  it("finds defaults", () => {
    const nameOf = (source: string) => {
      const { hasDefault, defaultName } = scanExports(source);

      return hasDefault && (defaultName ?? "unnamed");
    };

    assert.equal(nameOf("export default class A {}"), "A");
    assert.equal(nameOf("export default async function b() {}"), "b");
    assert.equal(nameOf("export default C;"), "C");
    assert.equal(nameOf("export { D as default };"), "D");
    assert.equal(nameOf("export { default } from './e';"), "unnamed");
    assert.equal(nameOf("export default class extends A {}"), "unnamed");
    assert.equal(nameOf("export default null;"), "unnamed");
    assert.equal(nameOf("export default memo(A);"), "unnamed");
    assert.equal(nameOf("export const a = 1;"), false);
  });

  it("reports sources it cannot list reliably", () => {
    for (const source of [
      "export * from './a';",
      "export const { a, b } = c;",
      "export const a = 1, b = 2;",
      "export let a, b\nfoo()",
      "export const a = 1,\n  { b } = c;",
      "export namespace N { export const a = 1; }",
      "  export const a = 1;",
      "@dec export class A {}",
      "export = a;",
      "const a = `unclosed\nexport const b = 1;",
      "/* unclosed\nexport const b = 1;"
    ]) {
      assert.equal(scanExports(source).complete, false, source);
    }
  });
});
