import * as path from "node:path";
import * as vscode from "vscode";
import {
  type BarrelResult,
  generateBarrel,
  generateBarrelTree,
  getAllSubFolders
} from "./utils";
import { BarrelWatchers } from "./watcher";

const RESULT_MESSAGES: Record<BarrelResult, string> = {
  created: "Barrel file created successfully.",
  updated: "Barrel file updated successfully.",
  unchanged: "Barrel file is up to date.",
  empty: "No files to export in this folder."
};

export function activate(context: vscode.ExtensionContext) {
  const watchers = new BarrelWatchers(context.workspaceState, handleError);

  context.subscriptions.push(watchers);
  watchers.restore();

  register(context, "executeBarrel", executeBarrel);
  register(context, "executeStepwiseBarrel", executeStepwiseBarrel);
  register(context, "executeRecursiveBarrel", executeRecursiveBarrel);
  register(context, "executeWatcherBarrel", () =>
    executeWatcherBarrel(watchers)
  );
  register(context, "stopWatcherBarrel", () => stopWatcherBarrel(watchers));
}

const register = (
  context: vscode.ExtensionContext,
  commandName: string,
  command: (uri?: vscode.Uri) => Promise<void>
) => {
  context.subscriptions.push(
    vscode.commands.registerCommand(
      `barrelify.${commandName}`,
      (uri?: vscode.Uri) => command(uri).catch(handleError)
    )
  );
};

const handleError = (error: Error) => {
  vscode.window.showErrorMessage(`Barrelify: ${error.message}`);
};

const generateAndReport = async (folderPath: string) => {
  const result = await generateBarrel(folderPath);

  vscode.window.showInformationMessage(RESULT_MESSAGES[result]);
};

const pickWorkspaceFolder = async () => {
  const workspaceFolders = vscode.workspace.workspaceFolders ?? [];

  return workspaceFolders.length > 1
    ? vscode.window.showWorkspaceFolderPick()
    : workspaceFolders[0];
};

const pickFolder = async (): Promise<string | undefined> => {
  const workspaceFolder = await pickWorkspaceFolder();

  if (!workspaceFolder) {
    return undefined;
  }

  const rootPath = workspaceFolder.uri.fsPath;
  const subFolders = await getAllSubFolders(rootPath, rootPath);
  const selected = await vscode.window.showQuickPick(
    [
      { label: "/", description: "- workspace root" },
      ...subFolders.map((label) => ({ label }))
    ],
    { placeHolder: "Select a folder to create a barrel file in" }
  );

  return selected && path.join(rootPath, selected.label);
};

const executeBarrel = async (uri?: vscode.Uri) => {
  if (uri?.scheme === "file") {
    await generateAndReport(uri.fsPath);
  }
};

const executeStepwiseBarrel = async () => {
  const folderPath = await pickFolder();

  if (folderPath) {
    await generateAndReport(folderPath);
  }
};

const executeRecursiveBarrel = async (uri?: vscode.Uri) => {
  const folderPath = uri?.scheme === "file" ? uri.fsPath : await pickFolder();

  if (!folderPath) {
    return;
  }

  const results = await generateBarrelTree(folderPath);
  const count = (wanted: BarrelResult) =>
    results.filter((result) => result === wanted).length;

  vscode.window.showInformationMessage(
    `Barrel files: ${count("created")} created, ${count("updated")} updated, ${count("unchanged")} up to date.`
  );
};

const executeWatcherBarrel = async (watchers: BarrelWatchers) => {
  const folderPath = await pickFolder();

  if (folderPath) {
    await generateBarrel(folderPath);
    watchers.start(folderPath);
    vscode.window.showInformationMessage(
      `Watching ${vscode.workspace.asRelativePath(folderPath)} for changes`
    );
  }
};

const stopWatcherBarrel = async (watchers: BarrelWatchers) => {
  if (!watchers.folders.length) {
    vscode.window.showInformationMessage("No folders are being watched.");
    return;
  }

  const selected = await vscode.window.showQuickPick(
    watchers.folders.map((folderPath) => ({
      label: vscode.workspace.asRelativePath(folderPath),
      folderPath
    })),
    { canPickMany: true, placeHolder: "Select folders to stop watching" }
  );

  for (const { folderPath } of selected ?? []) {
    watchers.stop(folderPath);
  }
};
