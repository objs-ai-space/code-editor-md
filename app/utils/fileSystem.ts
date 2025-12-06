export interface FileNode {
  name: string;
  type: "file" | "folder";
  children?: FileNode[];
  content?: string;
}

import { getFileSystem } from "./fileSystemManager";

// Export a function to get current file system instead of static mock
export function getCurrentFileSystem(): FileNode {
  return getFileSystem();
}

// Keep mockFileSystem for backward compatibility, but it will use current system
export const mockFileSystem: FileNode = getFileSystem();

export function getAllFiles(node: FileNode, path = "", isRoot = true): Array<{ path: string; content: string }> {
  const files: Array<{ path: string; content: string }> = [];
  
  // Don't include root node name in the path
  const currentPath = isRoot ? "" : (path ? `${path}/${node.name}` : node.name);

  if (node.type === "file" && node.content !== undefined) {
    files.push({ path: currentPath, content: node.content });
  }

  if (node.children) {
    for (const child of node.children) {
      files.push(...getAllFiles(child, currentPath, false));
    }
  }

  return files;
}

export function getFileTreeStructure(node: FileNode, path = "", indent = ""): string {
  let structure = "";
  const currentPath = path ? `${path}/${node.name}` : node.name;
  
  if (node.type === "folder") {
    structure += `${indent}📁 ${node.name}\n`;
    if (node.children) {
      for (const child of node.children) {
        structure += getFileTreeStructure(child, currentPath, indent + "  ");
      }
    }
  } else {
    structure += `${indent}📄 ${node.name}\n`;
  }
  
  return structure;
}

export function getFileContextSummary(): string {
  const currentFileSystem = getCurrentFileSystem();
  const allFiles = getAllFiles(currentFileSystem);
  const fileTree = getFileTreeStructure(currentFileSystem);
  
  // Create a concise summary
  const fileList = allFiles.map(f => f.path).join(", ");
  
  return `Project Structure:
${fileTree}

Available Files: ${fileList}

You can reference these files when helping the user. If they ask about a specific file, you can provide details about it.`;
}

