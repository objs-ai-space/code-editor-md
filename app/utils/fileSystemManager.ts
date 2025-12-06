import { FileNode } from "./fileSystem";

const STORAGE_KEY = "fileSystem";
const VERSION_KEY = "fileSystemVersion";
const CURRENT_VERSION = 6; // Increment this to force reset on structure changes

// Default file system structure - games folder will be created by mergeApiFilesIntoFileSystem
const defaultFileSystem: FileNode = {
  name: "root",
  type: "folder",
  children: [
    // Games folder and files will be added by mergeApiFilesIntoFileSystem
  ],
};

// Helper function to find or create a folder by path
function findOrCreateFolder(parent: FileNode, folderName: string): FileNode {
  if (!parent.children) {
    parent.children = [];
  }
  
  let folder = parent.children.find((c: FileNode) => c.name === folderName && c.type === "folder");
  if (!folder) {
    folder = { name: folderName, type: "folder", children: [] };
    parent.children.push(folder);
  }
  
  return folder;
}

// Merge files from API into the file system
export function mergeApiFilesIntoFileSystem(
  fileSystem: FileNode,
  mdFiles: Array<{ name: string; path: string; content: string }>,
  tsxFiles: Array<{ name: string; path: string; content: string }>
): FileNode {
  const newFileSystem = JSON.parse(JSON.stringify(fileSystem));
  
  // Helper function to get or create category folder (games, office, etc.)
  function getCategoryFolder(categoryName: string): FileNode {
    if (!newFileSystem.children) {
      newFileSystem.children = [];
    }
    
    let categoryFolder = newFileSystem.children.find((c: FileNode) => c.name === categoryName && c.type === "folder");
    if (!categoryFolder) {
      categoryFolder = { name: categoryName, type: "folder", children: [] };
      newFileSystem.children.push(categoryFolder);
    }
    
    return categoryFolder;
  }
  
  // Helper function to add file to folder structure
  function addFileToStructure(file: { name: string; path: string; content: string }, rootFolder: FileNode) {
    const pathParts = file.path.split("/").filter(Boolean);
    const fileName = pathParts[pathParts.length - 1];
    const folderPath = pathParts.slice(0, -1);
    
    // Navigate/create folder structure
    let currentFolder = rootFolder;
    for (const folderName of folderPath) {
      currentFolder = findOrCreateFolder(currentFolder, folderName);
    }
    
    // Add/update file
    if (!currentFolder.children) {
      currentFolder.children = [];
    }
    
    const existingFileIdx = currentFolder.children.findIndex((c: FileNode) => c.name === fileName);
    if (existingFileIdx >= 0) {
      currentFolder.children[existingFileIdx].content = file.content;
    } else {
      currentFolder.children.push({
        name: fileName,
        type: "file",
        content: file.content,
      });
    }
  }
  
  // Process .md files - organize by category (first path segment: games, office, etc.)
  for (const file of mdFiles) {
    const pathParts = file.path.split("/").filter(Boolean);
    
    if (pathParts.length > 0) {
      // Determine category from first path segment (games, office, etc.)
      // If no category prefix, default to "games" for backward compatibility
      const categoryName = pathParts.length > 1 ? pathParts[0] : "games";
      const categoryFolder = getCategoryFolder(categoryName);
      
      if (pathParts.length === 1) {
        // File at category root level
        if (!categoryFolder.children) {
          categoryFolder.children = [];
        }
        const existingFileIdx = categoryFolder.children.findIndex((c: FileNode) => c.name === file.name);
        if (existingFileIdx >= 0) {
          categoryFolder.children[existingFileIdx].content = file.content;
        } else {
          categoryFolder.children.push({
            name: file.name,
            type: "file",
            content: file.content,
          });
        }
      } else {
        // File in subdirectory - adjust path to remove category prefix
        const adjustedFile = {
          ...file,
          path: pathParts.slice(1).join("/")
        };
        addFileToStructure(adjustedFile, categoryFolder);
      }
    }
  }
  
  // Process .tsx files - organize by category (first path segment: games, office, etc.)
  for (const file of tsxFiles) {
    const pathParts = file.path.split("/").filter(Boolean);
    
    if (pathParts.length > 0) {
      // Determine category from first path segment (games, office, etc.)
      // If no category prefix, default to "games" for backward compatibility
      const categoryName = pathParts.length > 1 ? pathParts[0] : "games";
      const categoryFolder = getCategoryFolder(categoryName);
      
      if (pathParts.length === 1) {
        // File at category root level
        if (!categoryFolder.children) {
          categoryFolder.children = [];
        }
        const existingFileIdx = categoryFolder.children.findIndex((c: FileNode) => c.name === file.name);
        if (existingFileIdx >= 0) {
          categoryFolder.children[existingFileIdx].content = file.content;
        } else {
          categoryFolder.children.push({
            name: file.name,
            type: "file",
            content: file.content,
          });
        }
      } else {
        // File in subdirectory - adjust path to remove category prefix
        const adjustedFile = {
          ...file,
          path: pathParts.slice(1).join("/")
        };
        addFileToStructure(adjustedFile, categoryFolder);
      }
    }
  }
  
  return newFileSystem;
}

export function getFileSystem(): FileNode {
  if (typeof window === "undefined") return defaultFileSystem;
  
  try {
    // Check version - reset if outdated
    const storedVersion = localStorage.getItem(VERSION_KEY);
    if (!storedVersion || parseInt(storedVersion) < CURRENT_VERSION) {
      // Version mismatch - reset to default
      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(VERSION_KEY, CURRENT_VERSION.toString());
      saveFileSystem(defaultFileSystem);
      return defaultFileSystem;
    }
    
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      saveFileSystem(defaultFileSystem);
      return defaultFileSystem;
    }
    return JSON.parse(stored);
  } catch {
    return defaultFileSystem;
  }
}

export function saveFileSystem(fileSystem: FileNode): void {
  if (typeof window === "undefined") return;
  
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fileSystem));
  } catch (error) {
    console.error("Failed to save file system:", error);
  }
}

function findNodeByPath(node: FileNode, pathParts: string[], currentPath: string[] = []): FileNode | null {
  if (pathParts.length === 0) return node;
  
  const [nextPart, ...rest] = pathParts;
  
  if (node.children) {
    for (const child of node.children) {
      if (child.name === nextPart) {
        return findNodeByPath(child, rest, [...currentPath, child.name]);
      }
    }
  }
  
  return null;
}

function findParentNode(node: FileNode, pathParts: string[], currentPath: string[] = []): { parent: FileNode; index: number } | null {
  if (pathParts.length <= 1) {
    return { parent: node, index: -1 };
  }
  
  const [nextPart, ...rest] = pathParts;
  
  if (node.children) {
    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i];
      if (child.name === nextPart) {
        if (rest.length === 1) {
          return { parent: child, index: i };
        }
        return findParentNode(child, rest, [...currentPath, child.name]);
      }
    }
  }
  
  return null;
}

export function addFile(
  fileSystem: FileNode,
  parentPath: string,
  fileName: string,
  content: string = ""
): FileNode {
  const pathParts = parentPath === "" ? [] : parentPath.split("/").filter(Boolean);
  const newFileSystem = JSON.parse(JSON.stringify(fileSystem)); // Deep clone
  
  if (pathParts.length === 0) {
    // Adding to root
    if (!newFileSystem.children) {
      newFileSystem.children = [];
    }
    newFileSystem.children.push({
      name: fileName,
      type: "file",
      content,
    });
  } else {
    const parentInfo = findParentNode(newFileSystem, pathParts);
    if (parentInfo && parentInfo.parent) {
      if (!parentInfo.parent.children) {
        parentInfo.parent.children = [];
      }
      
      // Check if file already exists
      const exists = parentInfo.parent.children.some((child: FileNode) => child.name === fileName);
      if (exists) {
        throw new Error(`File "${fileName}" already exists`);
      }
      
      parentInfo.parent.children.push({
        name: fileName,
        type: "file",
        content,
      });
    } else {
      throw new Error(`Parent path "${parentPath}" not found`);
    }
  }
  
  saveFileSystem(newFileSystem);
  return newFileSystem;
}

export function addFolder(
  fileSystem: FileNode,
  parentPath: string,
  folderName: string
): FileNode {
  const pathParts = parentPath === "" ? [] : parentPath.split("/").filter(Boolean);
  const newFileSystem = JSON.parse(JSON.stringify(fileSystem)); // Deep clone
  
  if (pathParts.length === 0) {
    // Adding to root
    if (!newFileSystem.children) {
      newFileSystem.children = [];
    }
    newFileSystem.children.push({
      name: folderName,
      type: "folder",
      children: [],
    });
  } else {
    const parentInfo = findParentNode(newFileSystem, pathParts);
    if (parentInfo && parentInfo.parent) {
      if (!parentInfo.parent.children) {
        parentInfo.parent.children = [];
      }
      
      // Check if folder already exists
      const exists = parentInfo.parent.children.some((child: FileNode) => child.name === folderName);
      if (exists) {
        throw new Error(`Folder "${folderName}" already exists`);
      }
      
      parentInfo.parent.children.push({
        name: folderName,
        type: "folder",
        children: [],
      });
    } else {
      throw new Error(`Parent path "${parentPath}" not found`);
    }
  }
  
  saveFileSystem(newFileSystem);
  return newFileSystem;
}

export function updateFileContent(
  fileSystem: FileNode,
  filePath: string,
  content: string
): FileNode {
  const pathParts = filePath.split("/").filter(Boolean);
  const newFileSystem = JSON.parse(JSON.stringify(fileSystem)); // Deep clone
  
  const file = findNodeByPath(newFileSystem, pathParts);
  if (file && file.type === "file") {
    file.content = content;
    saveFileSystem(newFileSystem);
  }
  
  return newFileSystem;
}

export function deleteNode(
  fileSystem: FileNode,
  nodePath: string
): FileNode {
  const pathParts = nodePath.split("/").filter(Boolean);
  const newFileSystem = JSON.parse(JSON.stringify(fileSystem)); // Deep clone
  
  if (pathParts.length === 1) {
    // Deleting from root
    if (newFileSystem.children) {
      newFileSystem.children = newFileSystem.children.filter(
        (child: FileNode) => child.name !== pathParts[0]
      );
    }
  } else {
    const [nodeName, ...parentPathParts] = pathParts.reverse();
    const parentPath = parentPathParts.reverse().join("/");
    const parentInfo = findParentNode(newFileSystem, [...parentPath.split("/"), nodeName]);
    
    if (parentInfo && parentInfo.parent) {
      const parent = findNodeByPath(newFileSystem, parentPath.split("/").filter(Boolean));
      if (parent && parent.children) {
        parent.children = parent.children.filter(
          (child: FileNode) => child.name !== nodeName
        );
      }
    }
  }
  
  saveFileSystem(newFileSystem);
  return newFileSystem;
}
