import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { isBarrelFile } from "./barrel";
import { generateBarrel, getSettings } from "./utils";

// Branch switches and bulk moves fire many events at once; handle them together.
const DEBOUNCE_MS = 200;
const STATE_KEY = "watchedFolders";

export class BarrelWatchers implements vscode.Disposable {
  private readonly watchers = new Map<string, vscode.Disposable>();
  private readonly statusBarItem = vscode.window.createStatusBarItem(
    "barrelify.watchers",
    vscode.StatusBarAlignment.Right
  );

  constructor(
    private readonly state: vscode.Memento,
    private readonly onError: (error: Error) => void
  ) {
    this.statusBarItem.name = "Barrelify";
    this.statusBarItem.command = "barrelify.stopWatcherBarrel";
  }

  get folders(): string[] {
    return [...this.watchers.keys()];
  }

  /** Resumes the watches of the previous session. */
  restore() {
    for (const folderPath of this.state.get<string[]>(STATE_KEY, [])) {
      if (fs.existsSync(folderPath)) {
        this.watch(folderPath);
      }
    }

    this.update();
  }

  start(folderPath: string) {
    this.watch(folderPath);
    this.update();
  }

  stop(folderPath: string) {
    this.watchers.get(folderPath)?.dispose();
    this.watchers.delete(folderPath);
    this.update();
  }

  /** Runs when the window closes, so the saved watches must stay untouched. */
  dispose() {
    for (const watcher of this.watchers.values()) {
      watcher.dispose();
    }

    this.watchers.clear();
    this.statusBarItem.dispose();
  }

  private watch(folderPath: string) {
    if (this.watchers.has(folderPath)) {
      return;
    }

    const folder = vscode.Uri.file(folderPath);
    let timer: NodeJS.Timeout | undefined;

    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => this.regenerate(folderPath), DEBOUNCE_MS);
    };

    const onEntry = (uri: vscode.Uri) => {
      if (!isBarrelFile(path.basename(uri.fsPath))) {
        schedule();
      }
    };

    const entries = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(folder, "*")
    );

    entries.onDidCreate(onEntry);
    entries.onDidDelete(onEntry);
    entries.onDidChange((uri) => {
      const { exportStyle, exportDefaults } = getSettings(folderPath);

      // `export *` does not depend on what is inside the files.
      if (exportStyle === "named" || exportDefaults) {
        onEntry(uri);
      }
    });

    const subfolderBarrels = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(folder, "*/index.{ts,tsx,js,jsx}"),
      false,
      true,
      false
    );
    const onSubfolderBarrel = () => {
      if (getSettings(folderPath).exportSubfolders) {
        schedule();
      }
    };

    subfolderBarrels.onDidCreate(onSubfolderBarrel);
    subfolderBarrels.onDidDelete(onSubfolderBarrel);

    this.watchers.set(
      folderPath,
      new vscode.Disposable(() => {
        clearTimeout(timer);
        entries.dispose();
        subfolderBarrels.dispose();
      })
    );
  }

  private update() {
    const { folders } = this;

    this.state.update(STATE_KEY, folders).then(undefined, this.onError);

    if (!folders.length) {
      this.statusBarItem.hide();
      return;
    }

    this.statusBarItem.text = `$(eye) Barrelify: ${folders.length}`;
    this.statusBarItem.tooltip = [
      "Watching (click to stop):",
      ...folders.map((folderPath) =>
        vscode.workspace.asRelativePath(folderPath)
      )
    ].join("\n");
    this.statusBarItem.show();
  }

  private async regenerate(folderPath: string) {
    if (!fs.existsSync(folderPath)) {
      this.stop(folderPath);
      return;
    }

    try {
      await generateBarrel(folderPath);
    } catch (error) {
      this.onError(error as Error);
    }
  }
}
