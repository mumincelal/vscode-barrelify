import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { type FolderListing, getBarrelFileName, renderBarrel } from "./barrel";

export type BarrelResult = "created" | "updated" | "unchanged" | "empty";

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

export const generateBarrel = async (
  folderPath: string
): Promise<BarrelResult> => {
  const listing = await readFolder(folderPath);
  const barrelFileName = getBarrelFileName(listing.files);

  if (!barrelFileName) {
    return "empty";
  }

  const barrelFilePath = path.join(folderPath, barrelFileName);
  const exists = listing.files.includes(barrelFileName);
  const existing = exists ? fs.readFileSync(barrelFilePath, "utf8") : "";
  const content = renderBarrel(existing, listing);

  // Trailing whitespace alone is a formatter's business, not a reason to write.
  if (exists && content.trim() === existing.trim()) {
    return "unchanged";
  }

  fs.writeFileSync(barrelFilePath, content);

  return exists ? "updated" : "created";
};

const isIgnoredFolder = (name: string) =>
  name === "node_modules" || name.startsWith(".");

export const getAllSubFolders = async (
  directory: string,
  root: string
): Promise<string[]> => {
  const { folders } = await readFolder(directory);
  const subFolders: string[] = [];

  for (const folder of folders.filter((name) => !isIgnoredFolder(name))) {
    const absolutePath = path.join(directory, folder);

    subFolders.push(
      path.relative(root, absolutePath),
      ...(await getAllSubFolders(absolutePath, root))
    );
  }

  return subFolders;
};
