<h1 align="center">
  <img src="https://raw.githubusercontent.com/mumincelal/vscode-barrelify/main/images/icon.png" alt="" width="96" height="96">
  <br>
  Barrelify
</h1>

<p align="center">
  Barrel files for JavaScript and TypeScript, written and kept up to date by Visual Studio Code.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=mumincelal.barrelify"><img src="https://vsmarketplacebadges.dev/version-short/mumincelal.barrelify.svg?color=48566f" alt="Marketplace version"></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=mumincelal.barrelify"><img src="https://vsmarketplacebadges.dev/installs-short/mumincelal.barrelify.svg?color=48566f" alt="Marketplace installs"></a>
  <a href="https://github.com/mumincelal/vscode-barrelify/blob/main/LICENSE"><img src="https://img.shields.io/github/license/mumincelal/vscode-barrelify?color=48566f" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#getting-started">Getting started</a> ·
  <a href="#guide">Guide</a> ·
  <a href="#reference">Reference</a> ·
  <a href="#contributing">Contributing</a>
</p>

A barrel file is an `index` file that exports everything in its folder, so the rest of your code can import from the folder instead of from each file. Barrelify writes these files for you, and updates them without touching the code you added yourself.

```text
components/
├── Button.tsx
├── Input.tsx
├── Input.test.tsx
└── index.tsx         ← written by Barrelify
```

```ts
// components/index.tsx
export * from './Button';
export * from './Input';
```

## Features

**Generate barrel files**

- From the Explorer or the Command Palette
- For one folder, or for a whole folder tree at once
- For `.ts`, `.tsx`, `.js` and `.jsx` files

**Keep them up to date**

- Watch folders, and update when files are added, renamed or deleted
- See what is being watched in the status bar, also after a restart
- Keep your own code and comments in place

**Match your project**

- `export *`, or a list of every exported name with types kept apart
- Default exports and subfolders, if you want them
- Your quotes, semicolons and import extensions
- Your own rules for which files and folders to leave out

## Getting started

### 1. Install

Install [Barrelify from the Marketplace](https://marketplace.visualstudio.com/items?itemName=mumincelal.barrelify), or run this in a terminal:

```sh
code --install-extension mumincelal.barrelify
```

It needs Visual Studio Code 1.125 or later.

### 2. Create a barrel file

Right-click a folder in the Explorer and select **Execute Barrel File**.

### 3. Keep it up to date

Run the same command again after adding or deleting files, or let Barrelify [watch the folder](#watching-folders) for you.

## Guide

- [Whole folder trees](#whole-folder-trees)
- [Watching folders](#watching-folders)
- [What gets exported](#what-gets-exported)
- [Leaving files out](#leaving-files-out)
- [Named exports](#named-exports)
- [Default exports](#default-exports)
- [Subfolders](#subfolders)
- [Code style and ES modules](#code-style-and-es-modules)

### Whole folder trees

Right-click a folder and select **Execute Barrel File (Recursive)**. Every folder below it gets a barrel file, and each barrel file also exports the subfolders that have one:

```text
src/
├── index.ts          export * from './models';
│                     export * from './utils';
├── models/
│   ├── user.ts
│   └── index.ts      export * from './user';
└── utils/
    ├── format.ts
    └── index.ts      export * from './format';
```

Folders such as `node_modules` and `dist` are skipped, see [`barrelify.excludeFolders`](#settings).

### Watching folders

Run **Barrelify: Execute Barrel File (Watch)** from the Command Palette and select a folder. Its barrel file is updated whenever a file in the folder is added, renamed or deleted. With [named](#named-exports) or [default](#default-exports) exports, it is also updated when you save a file.

The status bar shows how many folders are being watched. Click it to stop watching some of them. Watched folders are remembered when you restart Visual Studio Code.

### What gets exported

Every `.ts`, `.tsx`, `.js` and `.jsx` file directly in the folder, except barrel files, `.d.ts` files, tests and whatever else you [leave out](#leaving-files-out).

**Your own code is never rewritten.** Barrelify adds, updates and removes only the kind of exports it writes itself. Imports, comments, constants, and exports from packages or deeper paths stay where they are:

```ts
import './styles.css';

export { theme as defaultTheme } from '../theme';
export * from './Button'; // kept up to date
export * from './Input'; // kept up to date
```

### Leaving files out

To leave out one file, comment out its export. Barrelify will not add it again:

```ts
export * from './Button';
// export * from './internal';
```

To leave out files by name, use a pattern. This replaces the default, so include the test files:

```json
{
  "barrelify.exclude": ["*.{test,spec,stories}.*", "*.config.*"]
}
```

### Named exports

List every exported name instead of using `export *`:

```json
{
  "barrelify.exportStyle": "named"
}
```

```ts
export { Button, buttonVariants } from './Button';
export type { ButtonProps } from './Button';
```

Simple lists like these are kept in sync with the source file, including those you wrote yourself. Lists with an alias, such as `export { a as b } from './a';`, are left alone.

Some exports cannot be listed reliably, for example `export const { a, b } = config;`. Files with such exports still use `export *`, so nothing goes missing.

### Default exports

`export *` does not include default exports. Turn this on to export them by name:

```json
{
  "barrelify.exportDefaults": true
}
```

```ts
export * from './Button';
export { default as Button } from './Button';
```

The name comes from the source file, as in `export default function Button()`. Without one, it is derived from the file name, so `date-picker.tsx` becomes `DatePicker`. If you change the name in the barrel file, yours is kept.

### Subfolders

[Recursive runs](#whole-folder-trees) always export subfolders. To do the same for single folders and while watching, set:

```json
{
  "barrelify.exportSubfolders": true
}
```

Only subfolders that have a barrel file are exported.

### Code style and ES modules

Match the rest of your code, and add the file extensions that ES modules in Node.js need:

```json
{
  "barrelify.quoteStyle": "double",
  "barrelify.semicolons": false,
  "barrelify.importExtension": "js"
}
```

```ts
export * from "./format.js"
export * from "./parse.js"
```

## Reference

### Commands

| Command                             | Explorer | Command Palette | Description                                                        |
| ----------------------------------- | :------: | :-------------: | ------------------------------------------------------------------ |
| **Execute Barrel File**             |   Yes    |       Yes       | Creates or updates the barrel file of a folder                     |
| **Execute Barrel File (Recursive)** |   Yes    |       Yes       | Does the same for a folder and everything below it                 |
| **Execute Barrel File (Watch)**     |          |       Yes       | Updates the barrel file of a folder, and again whenever it changes |
| **Stop Watching Folders**           |          |       Yes       | Lets you select folders to stop watching                           |

In the Command Palette, all commands start with `Barrelify:`.

### Settings

| Setting                      | Values                 | Default                | Description                                                                      |
| ---------------------------- | ---------------------- | ---------------------- | -------------------------------------------------------------------------------- |
| `barrelify.exclude`          | list of patterns       | `*.test.*`, `*.spec.*` | File names to leave out. Supports `*`, `?` and `{a,b}`. Matches names, not paths |
| `barrelify.excludeFolders`   | list of names          | see below              | Folders to skip in the folder list, in recursive runs and in subfolder exports   |
| `barrelify.exportStyle`      | `"star"`, `"named"`    | `"star"`               | `export *`, or a list of [every name](#named-exports)                            |
| `barrelify.exportDefaults`   | `true`, `false`        | `false`                | Also exports [default exports](#default-exports) by name                         |
| `barrelify.exportSubfolders` | `true`, `false`        | `false`                | Also exports [subfolders](#subfolders) that have a barrel file                   |
| `barrelify.quoteStyle`       | `"single"`, `"double"` | `"single"`             | Quotes around paths                                                              |
| `barrelify.semicolons`       | `true`, `false`        | `true`                 | Whether exports end with a semicolon                                             |
| `barrelify.importExtension`  | `"none"`, `"js"`       | `"none"`               | `./Button`, or `./Button.js`                                                     |

Skipped folders are `node_modules`, `dist`, `out`, `build`, `coverage`, `__tests__` and `__mocks__` by default. Folders that start with a dot are always skipped.

## Contributing

Bug reports and ideas are welcome in the [issues](https://github.com/mumincelal/vscode-barrelify/issues). To work on the code, you need Node.js and [pnpm](https://pnpm.io):

```sh
pnpm install

pnpm build   # compiles the extension to out
pnpm test    # unit tests
pnpm lint
```

Press <kbd>F5</kbd> in Visual Studio Code to try the extension in a new window. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org).

See the [changelog](https://github.com/mumincelal/vscode-barrelify/blob/main/CHANGELOG.md) for what changed in each version.

## License

[MIT](https://github.com/mumincelal/vscode-barrelify/blob/main/LICENSE) © Mümin Celal Pinar
