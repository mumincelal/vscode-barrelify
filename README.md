# Barrelify

[![semantic-release](https://img.shields.io/badge/semantic--release-angular-red?logo=semantic-release)](https://github.com/semantic-release/semantic-release)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Barrelify is a Visual Studio Code extension that generates barrel files (`index.ts`, `index.tsx`, `index.js` or `index.jsx`) for JavaScript and TypeScript projects and keeps them up to date.

A barrel file re-exports the modules of a folder, so other code can import from the folder instead of from each file. For a folder that contains `Button.tsx`, `Input.tsx` and `Input.test.tsx`, Barrelify writes this `index.tsx`:

```ts
export * from './Button';
export * from './Input';
```

## Features

- **Create and update:** generate a barrel file from the Explorer or the Command Palette.
- **Recursive generation:** create barrel files for a folder and everything below it.
- **Watch mode:** update a barrel file automatically when files are added, renamed or deleted.
- **Safe updates:** code and comments you add to a barrel file are preserved.
- **Configurable output:** choose the code style, the export style and which files to leave out.

## Getting started

Barrelify requires Visual Studio Code 1.125 or later.

1. Right-click a folder in the Explorer.
2. Select **Execute Barrel File**.

Barrelify creates the barrel file, or updates it if the folder already has one.

## Commands

| Command | Available in | Description |
| --- | --- | --- |
| **Execute Barrel File** | Explorer, Command Palette | Creates or updates the barrel file of one folder. |
| **Execute Barrel File (Recursive)** | Explorer, Command Palette | Creates or updates barrel files for a folder and all folders below it. Each barrel file also exports the subfolders that have one. |
| **Execute Barrel File (Watch)** | Command Palette | Updates the barrel file of one folder, then keeps it up to date as files change. |
| **Stop Watching Folders** | Command Palette, status bar | Lets you choose which folders to stop watching. |

In the Command Palette, commands start with `Barrelify:` and ask you to select a folder where one is needed.

The status bar shows how many folders are being watched. Watched folders are remembered when you restart Visual Studio Code.

## How barrel files are updated

- **Included files:** `.ts`, `.tsx`, `.js` and `.jsx` files directly in the folder. Barrel files, `.d.ts` files and files that match `barrelify.exclude` are left out.
- **Removed exports:** the export of a file is removed once the file is deleted or excluded.
- **Your own code:** other statements, comments and exports from packages stay as you wrote them.

To keep a single file out of a barrel file, comment out its export. Barrelify will not add it again:

```ts
export * from './Button';
// export * from './internal';
```

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `barrelify.exclude` | `["*.test.*", "*.spec.*"]` | File names to leave out. Supports `*`, `?` and `{a,b}`. Patterns match file names, not paths. |
| `barrelify.excludeFolders` | `["node_modules", "dist", "out", "build", "coverage", "__tests__", "__mocks__"]` | Folder names to skip in the folder list, in recursive runs and in subfolder exports. Folders that start with a dot are always skipped. |
| `barrelify.quoteStyle` | `"single"` | Quotes in generated exports: `"single"` or `"double"`. |
| `barrelify.semicolons` | `true` | Ends generated exports with a semicolon. |
| `barrelify.importExtension` | `"none"` | File extension in generated paths. `"js"` writes `./Button.js`, as Node.js ES modules require. |
| `barrelify.exportStyle` | `"star"` | `"star"` writes `export *`. `"named"` lists every exported name. |
| `barrelify.exportDefaults` | `false` | Also exports default exports by name. `export *` does not include them. |
| `barrelify.exportSubfolders` | `false` | Also exports subfolders that have their own barrel file. Recursive runs always do this. |

### Named and default exports

Suppose `Button.tsx` has a default export `Button` and a named type `ButtonProps`. These settings:

```json
{
  "barrelify.exportStyle": "named",
  "barrelify.exportDefaults": true
}
```

produce this barrel file:

```ts
export { default as Button } from './Button';
export type { ButtonProps } from './Button';
```

With `"named"`, Barrelify keeps simple lists such as `export { a, b } from './a';` in sync with the source file, including lists you wrote yourself. Lists that contain an alias are not changed. Files whose exports cannot be listed reliably, such as `export const { a, b } = config;`, are still exported with `export *`.

## Development

The project uses [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm build
pnpm test
```

To try the extension, open the project in Visual Studio Code and press `F5`. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org).

Report bugs and request features on [GitHub Issues](https://github.com/mumincelal/vscode-barrelify/issues).

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for the release history.

## Contributors

- [Mümin Celal Pinar](https://github.com/mumincelal)

## License

Released under the [MIT License](LICENSE).
