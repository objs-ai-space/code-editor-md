"use client";

import { useState, useEffect, useRef } from "react";
import MonacoEditor from "./components/MonacoEditor";
import FileExplorer from "./components/FileExplorer";
import ChatInterface from "./components/ChatInterface";
import MarkdownPreview from "./components/MarkdownPreview";
import CodeRunner from "./components/CodeRunner";
import { CodeEdit, applyCodeEdit } from "./utils/codeEdits";
import { updateFileContent, getFileSystem, addFile } from "./utils/fileSystemManager";
import { FileNode, getAllFiles } from "./utils/fileSystem";
import { FileCreation } from "./utils/fileCreation";

export default function Home() {
  const [editorContent, setEditorContent] = useState("");
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [language, setLanguage] = useState("typescript");
  const [fileExplorerWidth, setFileExplorerWidth] = useState(256); // Default 256px (w-64)
  const [fileExplorerCollapsed, setFileExplorerCollapsed] = useState(false);
  const [chatWidth, setChatWidth] = useState(320); // Default 320px (w-80)
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [codeRunnerWidth, setCodeRunnerWidth] = useState(500); // Default 500px
  const [isResizing, setIsResizing] = useState(false);
  const [resizingPanel, setResizingPanel] = useState<"fileExplorer" | "chat" | "codeRunner" | null>(null);
  const [showMarkdownPreview, setShowMarkdownPreview] = useState(false);
  const [showCodeRunner, setShowCodeRunner] = useState(false);
  const [fontSize, setFontSize] = useState(12);
  const [correspondingCode, setCorrespondingCode] = useState<string | null>(null);
  const resizeRef = useRef<HTMLDivElement>(null);

  // Load saved widths and font size from localStorage
  useEffect(() => {
    const savedChatWidth = localStorage.getItem("chatWidth");
    if (savedChatWidth) {
      setChatWidth(parseInt(savedChatWidth, 10));
    }
    const savedFileExplorerWidth = localStorage.getItem("fileExplorerWidth");
    if (savedFileExplorerWidth) {
      setFileExplorerWidth(parseInt(savedFileExplorerWidth, 10));
    }
    const savedCodeRunnerWidth = localStorage.getItem("codeRunnerWidth");
    if (savedCodeRunnerWidth) {
      setCodeRunnerWidth(parseInt(savedCodeRunnerWidth, 10));
    }
    const savedFontSize = localStorage.getItem("editorFontSize");
    if (savedFontSize) {
      const size = parseInt(savedFontSize, 10);
      // Clamp to valid range (7-15)
      setFontSize(Math.max(7, Math.min(15, size)));
    }
    const savedCollapsed = localStorage.getItem("fileExplorerCollapsed");
    if (savedCollapsed === "true") {
      setFileExplorerCollapsed(true);
    }
    const savedChatCollapsed = localStorage.getItem("chatCollapsed");
    if (savedChatCollapsed === "true") {
      setChatCollapsed(true);
    }
    const savedShowCodeRunner = localStorage.getItem("showCodeRunner");
    if (savedShowCodeRunner === "true") {
      setShowCodeRunner(true);
    }
  }, []);

  // Save widths and font size to localStorage
  useEffect(() => {
    localStorage.setItem("chatWidth", chatWidth.toString());
  }, [chatWidth]);

  useEffect(() => {
    localStorage.setItem("fileExplorerWidth", fileExplorerWidth.toString());
  }, [fileExplorerWidth]);

  useEffect(() => {
    localStorage.setItem("codeRunnerWidth", codeRunnerWidth.toString());
  }, [codeRunnerWidth]);

  useEffect(() => {
    localStorage.setItem("fileExplorerCollapsed", fileExplorerCollapsed.toString());
  }, [fileExplorerCollapsed]);

  useEffect(() => {
    localStorage.setItem("chatCollapsed", chatCollapsed.toString());
  }, [chatCollapsed]);

  useEffect(() => {
    localStorage.setItem("showCodeRunner", showCodeRunner.toString());
  }, [showCodeRunner]);

  useEffect(() => {
    localStorage.setItem("editorFontSize", fontSize.toString());
  }, [fontSize]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing || !resizingPanel) return;

      if (resizingPanel === "chat") {
        const newWidth = window.innerWidth - e.clientX;
        const minWidth = 250;
        const maxWidth = window.innerWidth * 0.7;
        if (newWidth >= minWidth && newWidth <= maxWidth) {
          setChatWidth(newWidth);
        }
      } else if (resizingPanel === "fileExplorer") {
        const newWidth = e.clientX;
        const minWidth = 150;
        const maxWidth = window.innerWidth * 0.4;
        if (newWidth >= minWidth && newWidth <= maxWidth) {
          setFileExplorerWidth(newWidth);
        }
      } else if (resizingPanel === "codeRunner") {
        // Calculate width from mouse position (left edge of code runner)
        // Account for chat panel (collapsed or expanded)
        const chatPanelWidth = chatCollapsed ? 48 : chatWidth;
        const newWidth = window.innerWidth - e.clientX - chatPanelWidth;
        const minWidth = 300;
        const maxWidth = (window.innerWidth - fileExplorerWidth - chatPanelWidth) * 0.7;
        if (newWidth >= minWidth && newWidth <= maxWidth) {
          setCodeRunnerWidth(newWidth);
        }
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      setResizingPanel(null);
    };

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, resizingPanel, chatCollapsed, chatWidth, fileExplorerWidth]);

  // Find corresponding .tsx/.jsx file for a .md file
  const findCorrespondingCodeFile = (mdFilePath: string): string | null => {
    const fileSystem = getFileSystem();
    const allFiles = getAllFiles(fileSystem);
    
    // Get base name without extension and directory
    // e.g., "docs/md/gomoku_game.md" -> "gomoku_game" or "gomoku_game.md" -> "gomoku_game"
    const pathParts = mdFilePath.split('/');
    const fileName = pathParts[pathParts.length - 1];
    let baseName = fileName.replace(/\.md$/, '');
    
    // Remove "_game" suffix if present (e.g., "gomoku_game" -> "gomoku")
    // Also handle hyphenated names (e.g., "connect-four_game" -> "connect-four")
    const codeBaseName = baseName.replace(/_game$/, '');
    
    // Look for corresponding .tsx or .jsx file
    // First try in the same directory, then try root level
    const possibleExtensions = ['.tsx', '.jsx', '.ts', '.js'];
    
    // Try same directory first (if file is in a subdirectory)
    if (pathParts.length > 1) {
      const directory = pathParts.slice(0, -1).join('/');
      // Try with original name first
      for (const ext of possibleExtensions) {
        const correspondingPath = `${directory}/${baseName}${ext}`;
        const file = allFiles.find(f => f.path === correspondingPath);
        if (file) {
          return file.content;
        }
      }
      // Try with code base name (without _game)
      for (const ext of possibleExtensions) {
        const correspondingPath = `${directory}/${codeBaseName}${ext}`;
        const file = allFiles.find(f => f.path === correspondingPath);
        if (file) {
          return file.content;
        }
      }
    }
    
    // Try root level (for files like docs/md/gomoku_game.md -> gomoku.tsx)
    // Try with code base name first (without _game suffix)
    for (const ext of possibleExtensions) {
      const correspondingPath = codeBaseName + ext;
      const file = allFiles.find(f => f.path === correspondingPath);
      if (file) {
        return file.content;
      }
    }
    // Fallback to original base name
    for (const ext of possibleExtensions) {
      const correspondingPath = baseName + ext;
      const file = allFiles.find(f => f.path === correspondingPath);
      if (file) {
        return file.content;
      }
    }
    
    return null;
  };

  const handleFileSelect = (filePath: string, content: string) => {
    // Always load the latest content from file system to ensure we have cached edits
    const fileSystem = getFileSystem();
    const allFiles = getAllFiles(fileSystem);
    const file = allFiles.find(f => f.path === filePath);
    const latestContent = file?.content !== undefined ? file.content : content;
    
    setEditorContent(latestContent);
    setCurrentFile(filePath);
    
    // Detect language from file extension
    const ext = filePath.split(".").pop()?.toLowerCase();
    const languageMap: Record<string, string> = {
      ts: "typescript",
      tsx: "typescript",
      js: "javascript",
      jsx: "javascript",
      json: "json",
      md: "markdown",
      css: "css",
      html: "html",
      py: "python",
      java: "java",
      cpp: "cpp",
      c: "c",
      go: "go",
      rs: "rust",
    };
    const detectedLanguage = languageMap[ext || ""] || "plaintext";
    setLanguage(detectedLanguage);
    
    // If it's a markdown file, find corresponding code file
    if (ext === "md" || ext === "markdown") {
      const correspondingCodeContent = findCorrespondingCodeFile(filePath);
      setCorrespondingCode(correspondingCodeContent);
    } else {
      setCorrespondingCode(null);
    }
    
    // Disable markdown preview when switching to non-markdown files
    if (ext !== "md" && ext !== "markdown") {
      setShowMarkdownPreview(false);
      // Keep CodeRunner available for all file types
    }
  };

  const handleEditorChange = (value: string | undefined) => {
    setEditorContent(value || "");
    // Auto-save file content when editing
    if (currentFile && value !== undefined) {
      const fileSystem = getFileSystem();
      updateFileContent(fileSystem, currentFile, value);
      // Dispatch event to notify other components (like FileExplorer) of the update
      window.dispatchEvent(new Event("fileSystemUpdated"));
    }
  };

  const handleApplyEdit = (edit: CodeEdit) => {
    if (edit.file === currentFile) {
      const newContent = applyCodeEdit(editorContent, edit);
      setEditorContent(newContent);
      // Save the edited content to file system
      if (currentFile) {
        const fileSystem = getFileSystem();
        updateFileContent(fileSystem, currentFile, newContent);
        // Dispatch event to notify other components
        window.dispatchEvent(new Event("fileSystemUpdated"));
      }
    }
  };

  const handleCreateFile = (fileCreation: FileCreation) => {
    try {
      // Extract parent path and filename
      const pathParts = fileCreation.filePath.split("/");
      const fileName = pathParts.pop() || "";
      const parentPath = pathParts.join("/");
      
      const fileSystem = getFileSystem();
      const updated = addFile(fileSystem, parentPath, fileName, fileCreation.content);
      
      // Open the newly created file
      handleFileSelect(fileCreation.filePath, fileCreation.content);
      
      // Refresh file explorer if needed
      window.dispatchEvent(new Event("fileSystemUpdated"));
    } catch (error: any) {
      alert(error.message || "Failed to create file");
    }
  };

  return (
    <div className="flex h-screen bg-zinc-50 dark:bg-black font-sans overflow-hidden">
      {/* Left Sidebar - File Explorer */}
      <div className="relative flex-shrink-0" style={{ width: fileExplorerCollapsed ? "48px" : `${fileExplorerWidth}px` }}>
        {/* Resize Handle */}
        {!fileExplorerCollapsed && (
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              setIsResizing(true);
              setResizingPanel("fileExplorer");
            }}
            className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize z-10 group hover:bg-blue-400/50"
            style={{ cursor: "col-resize" }}
          >
            <div className="absolute right-1/2 top-1/2 translate-x-1/2 -translate-y-1/2 w-0.5 h-16 bg-zinc-400 dark:bg-zinc-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        )}
        <FileExplorer 
          onFileSelect={handleFileSelect}
          onFileSystemChange={(fileSystem) => {
            // File system updated, refresh if needed
          }}
          collapsed={fileExplorerCollapsed}
          onToggleCollapse={() => setFileExplorerCollapsed(!fileExplorerCollapsed)}
        />
      </div>

      {/* Center - Monaco Editor */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="h-12 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between px-4">
          <span className="text-sm text-zinc-600 dark:text-zinc-400">
            {currentFile || "No file selected"}
          </span>
          <div className="flex items-center gap-3">
            {/* Zoom/Font Size Slider */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Aa</span>
              <input
                type="range"
                min="7"
                max="15"
                value={fontSize}
                onChange={(e) => setFontSize(parseInt(e.target.value, 10))}
                className="w-20 h-1 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                title={`Font size: ${fontSize}px`}
              />
              <span className="text-xs text-zinc-500 dark:text-zinc-400 w-8 text-right">{fontSize}px</span>
            </div>
            {/* CodeRunner button - available for all file types */}
            <button
              onClick={() => setShowCodeRunner(!showCodeRunner)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors flex items-center gap-2 ${
                showCodeRunner 
                  ? "bg-purple-600 text-white hover:bg-purple-700" 
                  : "bg-purple-500 text-white hover:bg-purple-600"
              }`}
            >
              <span>⚡</span>
              {showCodeRunner ? "Hide Code" : "Code Runner"}
            </button>
            {/* Markdown Preview button - only for markdown files */}
            {language === "markdown" && (
              <button
                onClick={() => setShowMarkdownPreview(!showMarkdownPreview)}
                className="px-3 py-1.5 text-xs font-medium bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors flex items-center gap-2"
              >
                {showMarkdownPreview ? (
                  <>
                    <span>👁️</span>
                    Hide Preview
                  </>
                ) : (
                  <>
                    <span>📄</span>
                    Show Preview
                  </>
                )}
              </button>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-hidden flex">
          {showCodeRunner ? (
            <>
              {/* Split view: Editor on left, Code Runner on right */}
              <div className="flex-1 border-r border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col">
                <div className="h-8 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center px-3">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Editor</span>
                </div>
                <div className="flex-1 p-4 overflow-hidden">
                  <MonacoEditor
                    value={editorContent}
                    language={language}
                    onChange={handleEditorChange}
                    height="100%"
                    fontSize={fontSize}
                  />
                </div>
              </div>
              <div className="relative flex-shrink-0" style={{ width: `${codeRunnerWidth}px` }}>
                {/* Resize Handle */}
                <div
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setIsResizing(true);
                    setResizingPanel("codeRunner");
                  }}
                  className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize z-10 group hover:bg-blue-400/50"
                  style={{ cursor: "col-resize" }}
                >
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-16 bg-zinc-400 dark:bg-zinc-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <div className="h-full border-l border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col">
                  <div className="h-8 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center px-3">
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Code Runner</span>
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <CodeRunner
                      markdownContent={editorContent}
                      onContentChange={(newContent) => {
                        setEditorContent(newContent);
                        // Save the updated content to file system when CodeRunner modifies it
                        if (currentFile) {
                          const fileSystem = getFileSystem();
                          updateFileContent(fileSystem, currentFile, newContent);
                          // Dispatch event to notify other components
                          window.dispatchEvent(new Event("fileSystemUpdated"));
                        }
                      }}
                      correspondingCodeFile={correspondingCode}
                    />
                  </div>
                </div>
              </div>
            </>
          ) : showMarkdownPreview && language === "markdown" ? (
            <>
              {/* Split view: Editor on left, Preview on right */}
              <div className="flex-1 border-r border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col">
                <div className="h-8 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center px-3">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Editor</span>
                </div>
                <div className="flex-1 p-4 overflow-hidden">
                  <MonacoEditor
                    value={editorContent}
                    language={language}
                    onChange={handleEditorChange}
                    height="100%"
                    fontSize={fontSize}
                  />
                </div>
              </div>
              <div className="flex-1 overflow-hidden flex flex-col">
                <div className="h-8 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center px-3">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Preview</span>
                </div>
                <div className="flex-1 overflow-hidden">
                  <MarkdownPreview content={editorContent} />
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 p-4 overflow-hidden flex flex-col">
              <div className="flex-1 min-h-0">
                <MonacoEditor
                  value={editorContent}
                  language={language}
                  onChange={handleEditorChange}
                  height="100%"
                  fontSize={fontSize}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Sidebar - Chat Interface */}
      <div className="relative flex-shrink-0" style={{ width: chatCollapsed ? "48px" : `${chatWidth}px` }}>
        {/* Resize Handle */}
        {!chatCollapsed && (
          <div
            ref={resizeRef}
            onMouseDown={(e) => {
              e.preventDefault();
              setIsResizing(true);
              setResizingPanel("chat");
            }}
            className={`absolute -left-1 top-0 bottom-0 w-2 cursor-col-resize z-10 group ${
              isResizing && resizingPanel === "chat" ? "bg-blue-500" : ""
            }`}
            style={{
              cursor: "col-resize",
            }}
          >
            <div className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-16 bg-zinc-400 dark:bg-zinc-500 rounded-full transition-opacity ${
              isResizing && resizingPanel === "chat" ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }`} />
          </div>
        )}
        <div className="h-full border-l border-zinc-200 dark:border-zinc-800">
          <ChatInterface 
            currentFile={currentFile} 
            currentFileContent={editorContent}
            onApplyEdit={handleApplyEdit}
            onCreateFile={handleCreateFile}
            collapsed={chatCollapsed}
            onToggleCollapse={() => setChatCollapsed(!chatCollapsed)}
          />
        </div>
      </div>
    </div>
  );
}
