import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import {
  type BarrelInput,
  type FolderListing,
  getBarrelFileName,
  isBarrelFile,
  isIgnoredFolder,
  renderBarrel,
  type Settings
} from "./barrel";

export type BarrelResult = "created" | "updated" | "unchanged" | "empty";

export const getSettings = (folderPath: string): Settings => {
  const configuration = vscode.workspace.getConfiguration(
    "barrelify",
    vscode.Uri.file(folderPath)
  );
  // Defaults live in package.json, so every key is always present.
  const get = <Key extends keyof Settings>(key: Key) =>
    configuration.get(key) as Settings[Key];

  return {
    exclude: get("exclude"),
    excludeFolders: get("excludeFolders"),
    quoteStyle: get("quoteStyle"),
    semicolons: get("semicolons"),
    importExtension: get("importExtension"),
    exportStyle: get("exportStyle"),
    exportDefaults: get("exportDefaults"),
    exportSubfolders: get("exportSubfolders")
  };
};

const readFolder = async (folderPath: string): Promise<FolderListing> => {
  const entries = await vscode.workspace.fs.readDirectory(
    vscode.Uri.file(folderPath)
  );
  const namesOf = (wanted: vscode.FileType) =>
    entries.filter(([, type]) => type === wanted).map(([name]) => name);

  return {
    files: namesOf(vscode.FileType.File),
    folders: namesOf(vscode.FileType.Directory)
  };
};

const readInput = async (
  folderPath: string,
  settings: Settings
): Promise<BarrelInput> => {
  const listing = await readFolder(folderPath);
  const folderBarrels = new Map<string, string>();

  if (settings.exportSubfolders) {
    for (const folder of listing.folders) {
      if (isIgnoredFolder(folder, settings)) {
        continue;
      }

      const { files } = await readFolder(path.join(folderPath, folder));
      const barrel = files.filter(isBarrelFile).sort()[0];

      if (barrel) {
        folderBarrels.set(folder, barrel);
      }
    }
  }

  return {
    ...listing,
    folderBarrels,
    readFile: (fileName) =>
      fs.readFileSync(path.join(folderPath, fileName), "utf8")
  };
};

export const generateBarrel = async (
  folderPath: string,
  settings = getSettings(folderPath)
): Promise<BarrelResult> => {
  const input = await readInput(folderPath, settings);
  const barrelFileName = getBarrelFileName(input, settings);

  if (!barrelFileName) {
    return "empty";
  }

  const barrelFilePath = path.join(folderPath, barrelFileName);
  const exists = input.files.includes(barrelFileName);
  const existing = exists ? fs.readFileSync(barrelFilePath, "utf8") : "";
  const content = renderBarrel(existing, input, settings);

  if (content === existing) {
    return exists ? "unchanged" : "empty";
  }

  fs.writeFileSync(barrelFilePath, content);

  return exists ? "updated" : "created";
};

/**
 * Generates barrels for a folder and everything below it. Goes bottom-up,
 * because a folder can only export subfolders that already have a barrel.
 */
export const generateBarrelTree = async (
  folderPath: string
): Promise<BarrelResult[]> => {
  const settings = { ...getSettings(folderPath), exportSubfolders: true };
  const { folders } = await readFolder(folderPath);
  const results: BarrelResult[] = [];

  for (const folder of folders) {
    if (!isIgnoredFolder(folder, settings)) {
      results.push(
        ...(await generateBarrelTree(path.join(folderPath, folder)))
      );
    }
  }

  results.push(await generateBarrel(folderPath, settings));

  return results;
};

export const getAllSubFolders = async (
  directory: string,
  root: string
): Promise<string[]> => {
  const settings = getSettings(root);
  const { folders } = await readFolder(directory);
  const subFolders: string[] = [];

  for (const folder of folders) {
    if (isIgnoredFolder(folder, settings)) {
      continue;
    }

    const absolutePath = path.join(directory, folder);

    subFolders.push(
      path.relative(root, absolutePath),
      ...(await getAllSubFolders(absolutePath, root))
    );
  }

  return subFolders;
};
