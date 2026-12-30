# Barrelify - Visual Studio Code Extension

[![semantic-release](https://img.shields.io/badge/semantic--release-angular-red?logo=semantic-release)](https://github.com/semantic-release/semantic-release)

## How to use

### Using the context menu

- Right click on a folder in the Explorer pane.
- Select this command: `Execute Barrel File`.
- This command will create a barrel file in the selected folder if barrel file does not exist.
- If the barrel file already exists, command will update barrel file.

### Using the command palette

- Bring up the command palette, and select `Barrelify: Execute Barrel File`.
- Select one of the folders in the list.
- This command will create a barrel file in the selected folder if barrel file does not exist.
- If the barrel file already exists, command will update barrel file.

---

- Bring up the command palette, and select `Barrelify: Execute Barrel File (Watch)`.
- Select one of the folders in the list.
- This command will create a barrel file in the selected folder if barrel file does not exist.
- If the barrel file already exists, command will update barrel file.
- This command will watch the selected folder and update barrel file when a file is created, deleted or renamed.
- To stop watching, select `Barrelify: Stop Watching Folders`.

### What gets exported

- Every `.ts`, `.tsx`, `.js` and `.jsx` file in the folder, except `index.*`, `*.d.ts`, `*.test.*` and `*.spec.*`.
- Anything you write in the barrel file by hand is kept as it is.
- To keep a file out of the barrel file, comment its line out: `// export * from './internal';`.

## Changelog

- [https://github.com/mumincelal/vscode-barrelify/blob/master/CHANGELOG.md](https://github.com/mumincelal/vscode-barrelify/blob/master/CHANGELOG.md)

## Contributors

- [Mümin Celal Pinar](https://github.com/mumincelal)

## License

MIT
