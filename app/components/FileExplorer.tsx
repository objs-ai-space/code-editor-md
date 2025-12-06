"use client";

import { useState, useEffect } from "react";
import { FileNode } from "../utils/fileSystem";
import {
  getFileSystem,
  addFile,
  addFolder,
  updateFileContent,
  deleteNode,
  mergeApiFilesIntoFileSystem,
  saveFileSystem,
} from "../utils/fileSystemManager";

interface FileExplorerProps {
  onFileSelect?: (filePath: string, content: string) => void;
  onFileSystemChange?: (fileSystem: FileNode) => void;
}

function FileIcon({ type }: { type: "file" | "folder" }) {
  if (type === "folder") {
    return (
      <svg
        className="w-4 h-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
        />
      </svg>
    );
  }
  return (
    <svg
      className="w-4 h-4"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
      />
    </svg>
  );
}

function FileTreeItem({
  node,
  level = 0,
  path = "",
  onFileSelect,
  onDelete,
}: {
  node: FileNode;
  level?: number;
  path?: string;
  onFileSelect?: (filePath: string, content: string) => void;
  onDelete?: (filePath: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(level < 2);
  const [isHovered, setIsHovered] = useState(false);
  const currentPath = path ? `${path}/${node.name}` : node.name;
  const isFolder = node.type === "folder";

  const handleClick = () => {
    if (isFolder) {
      setIsOpen(!isOpen);
    } else if (onFileSelect) {
      // Always allow file selection, use content if available, otherwise empty string
      // Check if content exists (could be empty string, which is valid)
      const content = node.content !== undefined ? node.content : "";
      onFileSelect(currentPath, content);
    }
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onDelete && confirm(`Delete ${node.name}?`)) {
      onDelete(currentPath);
    }
  };

  return (
    <div>
      <div
        className={`flex items-center gap-2 px-2 py-1 cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded text-sm group ${
          !isFolder ? "ml-4" : ""
        }`}
        style={{ paddingLeft: `${level * 16 + 8}px` }}
        onClick={handleClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {isFolder && (
          <span className="text-zinc-500">
            {isOpen ? "▼" : "▶"}
          </span>
        )}
        <FileIcon type={node.type} />
        <span className="flex-1 text-zinc-700 dark:text-zinc-300">{node.name}</span>
        {isHovered && onDelete && (
          <button
            onClick={handleDelete}
            className="opacity-0 group-hover:opacity-100 text-red-500 hover:text-red-700 text-xs px-1"
            title="Delete"
          >
            ✕
          </button>
        )}
      </div>
      {isFolder && isOpen && node.children && (
        <div>
          {node.children.map((child) => (
            <FileTreeItem
              key={child.name}
              node={child}
              level={level + 1}
              path={currentPath}
              onFileSelect={onFileSelect}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface FileExplorerProps {
  onFileSelect?: (filePath: string, content: string) => void;
  onFileSystemChange?: (fileSystem: FileNode) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export default function FileExplorer({ onFileSelect, onFileSystemChange, collapsed = false, onToggleCollapse }: FileExplorerProps) {
  const [fileSystem, setFileSystem] = useState<FileNode | null>(null);
  const [mounted, setMounted] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showAddFileDialog, setShowAddFileDialog] = useState(false);
  const [showAddFolderDialog, setShowAddFolderDialog] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [selectedParentPath, setSelectedParentPath] = useState("");

  // Load file system only on client side to prevent hydration mismatch
  // Also fetch files from API and merge them
  useEffect(() => {
    setMounted(true);
    
    async function loadFileSystem() {
      let currentSystem = getFileSystem();
      
      // Fetch files from API
      try {
        const response = await fetch("/api/files");
        if (response.ok) {
          const data = await response.json();
          if (data.success && (data.mdFiles?.length > 0 || data.tsxFiles?.length > 0)) {
            // Merge API files into file system
            currentSystem = mergeApiFilesIntoFileSystem(
              currentSystem,
              data.mdFiles || [],
              data.tsxFiles || []
            );
            saveFileSystem(currentSystem);
          }
        }
      } catch (error) {
        console.error("Failed to fetch files from API:", error);
      }
      
      setFileSystem(currentSystem);
      onFileSystemChange?.(currentSystem);
    }
    
    loadFileSystem();
  }, []);

  // Listen for file system updates
  useEffect(() => {
    const handleFileSystemUpdate = () => {
      const currentSystem = getFileSystem();
      setFileSystem(currentSystem);
      onFileSystemChange?.(currentSystem);
    };

    window.addEventListener("fileSystemUpdated", handleFileSystemUpdate);
    return () => window.removeEventListener("fileSystemUpdated", handleFileSystemUpdate);
  }, [onFileSystemChange]);

  const handleAddFile = (parentPath: string = "") => {
    setSelectedParentPath(parentPath);
    setShowAddFileDialog(true);
    setShowAddMenu(false);
  };

  const handleAddFolder = (parentPath: string = "") => {
    setSelectedParentPath(parentPath);
    setShowAddFolderDialog(true);
    setShowAddMenu(false);
  };

  const confirmAddFile = () => {
    if (!newFileName.trim() || !fileSystem) return;
    
    try {
      const updated = addFile(fileSystem, selectedParentPath, newFileName.trim());
      setFileSystem(updated);
      onFileSystemChange?.(updated);
      setNewFileName("");
      setShowAddFileDialog(false);
      // Dispatch event to notify other components
      window.dispatchEvent(new Event("fileSystemUpdated"));
    } catch (error: any) {
      alert(error.message || "Failed to add file");
    }
  };

  const confirmAddFolder = () => {
    if (!newFolderName.trim() || !fileSystem) return;
    
    try {
      const updated = addFolder(fileSystem, selectedParentPath, newFolderName.trim());
      setFileSystem(updated);
      onFileSystemChange?.(updated);
      setNewFolderName("");
      setShowAddFolderDialog(false);
      // Dispatch event to notify other components
      window.dispatchEvent(new Event("fileSystemUpdated"));
    } catch (error: any) {
      alert(error.message || "Failed to add folder");
    }
  };

  const handleDelete = (filePath: string) => {
    if (!fileSystem) return;
    try {
      const updated = deleteNode(fileSystem, filePath);
      setFileSystem(updated);
      onFileSystemChange?.(updated);
    } catch (error: any) {
      alert(error.message || "Failed to delete");
    }
  };

  // Show loading state while mounting to prevent hydration mismatch
  if (!mounted || !fileSystem) {
    return (
      <div className="h-full bg-zinc-50 dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800">
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            EXPLORER
          </h2>
        </div>
        <div className="p-4 text-sm text-zinc-500">Loading...</div>
      </div>
    );
  }

  if (collapsed) {
    return (
      <div className="h-full bg-zinc-50 dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 flex flex-col items-center py-4">
        <button
          onClick={onToggleCollapse}
          className="p-2 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded transition-colors"
          title="Expand Explorer"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div className="h-full bg-zinc-50 dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 overflow-y-auto relative">
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            EXPLORER
          </h2>
          <div className="flex items-center gap-2">
            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                className="p-1 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded transition-colors"
                title="Collapse Explorer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
            )}
            <div className="relative">
              <button
                onClick={() => setShowAddMenu(!showAddMenu)}
                className="px-2 py-1 text-xs font-medium bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                title="Add File or Folder"
              >
                +
              </button>
              {showAddMenu && (
                <div className="absolute top-full right-0 mt-1 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-lg z-50 min-w-32">
                  <button
                    onClick={() => handleAddFile("")}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-t-lg"
                  >
                    📄 New File
                  </button>
                  <button
                    onClick={() => handleAddFolder("")}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-b-lg"
                  >
                    📁 New Folder
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="py-2">
        {fileSystem.children?.filter((child) => child.name !== "docs").map((child) => (
          <FileTreeItem
            key={child.name}
            node={child}
            onFileSelect={onFileSelect}
            onDelete={handleDelete}
          />
        ))}
      </div>

      {/* Add File Dialog */}
      {showAddFileDialog && (
        <div 
          className="absolute inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAddFileDialog(false);
            }
          }}
        >
          <div 
            className="bg-white dark:bg-zinc-800 rounded-lg p-4 w-80"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold mb-3 text-zinc-900 dark:text-zinc-100">
              New File
            </h3>
            <input
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder="filename.tsx"
              className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm mb-3"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  confirmAddFile();
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setShowAddFileDialog(false);
                }
              }}
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowAddFileDialog(false)}
                className="px-3 py-1.5 text-xs border border-zinc-300 dark:border-zinc-700 rounded hover:bg-zinc-100 dark:hover:bg-zinc-700"
              >
                Cancel
              </button>
              <button
                onClick={confirmAddFile}
                className="px-3 py-1.5 text-xs bg-blue-500 text-white rounded hover:bg-blue-600"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Folder Dialog */}
      {showAddFolderDialog && (
        <div 
          className="absolute inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAddFolderDialog(false);
            }
          }}
        >
          <div 
            className="bg-white dark:bg-zinc-800 rounded-lg p-4 w-80"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold mb-3 text-zinc-900 dark:text-zinc-100">
              New Folder
            </h3>
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="folder-name"
              className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm mb-3"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  confirmAddFolder();
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setShowAddFolderDialog(false);
                }
              }}
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowAddFolderDialog(false)}
                className="px-3 py-1.5 text-xs border border-zinc-300 dark:border-zinc-700 rounded hover:bg-zinc-100 dark:hover:bg-zinc-700"
              >
                Cancel
              </button>
              <button
                onClick={confirmAddFolder}
                className="px-3 py-1.5 text-xs bg-blue-500 text-white rounded hover:bg-blue-600"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

