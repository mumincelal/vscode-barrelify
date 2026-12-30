import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { isBarrelFile } from "./barrel";
import { generateBarrel } from "./utils";

// Branch switches and bulk moves fire many events at once; handle them together.
const DEBOUNCE_MS = 200;

export class BarrelWatchers implements vscode.Disposable {
  private readonly watchers = new Map<string, vscode.Disposable>();

  constructor(private readonly onError: (error: Error) => void) {}

  get folders(): string[] {
    return [...this.watchers.keys()];
  }

  start(folderPath: string) {
    if (this.watchers.has(folderPath)) {
      return;
    }

    // Only direct children matter: a barrel exports its own folder.
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(vscode.Uri.file(folderPath), "*"),
      false,
      true,
      false
    );
    let timer: NodeJS.Timeout | undefined;

    const schedule = (uri: vscode.Uri) => {
      if (isBarrelFile(path.basename(uri.fsPath))) {
        return;
      }

      clearTimeout(timer);
      timer = setTimeout(() => this.regenerate(folderPath), DEBOUNCE_MS);
    };

    watcher.onDidCreate(schedule);
    watcher.onDidDelete(schedule);

    this.watchers.set(
      folderPath,
      new vscode.Disposable(() => {
        clearTimeout(timer);
        watcher.dispose();
      })
    );
  }

  stop(folderPath: string) {
    this.watchers.get(folderPath)?.dispose();
    this.watchers.delete(folderPath);
  }

  dispose() {
    for (const folderPath of this.folders) {
      this.stop(folderPath);
    }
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
