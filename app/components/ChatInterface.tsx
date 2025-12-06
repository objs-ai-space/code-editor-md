"use client";

import { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import { getAllFiles, getFileContextSummary, getCurrentFileSystem } from "../utils/fileSystem";
import { parseCodeEdits, CodeEdit } from "../utils/codeEdits";
import { parseFileCreations, FileCreation } from "../utils/fileCreation";
import {
  getChatSessions,
  createNewSession,
  updateSession,
  deleteSession,
  generateSessionTitle,
  saveChatSessions,
  ChatSession,
} from "../utils/chatSessions";

interface Message {
  role: "user" | "assistant";
  content: string;
  edits?: CodeEdit[];
  fileCreations?: FileCreation[];
}

interface ChatInterfaceProps {
  currentFile?: string | null;
  currentFileContent?: string;
  onApplyEdit?: (edit: CodeEdit) => void;
  onCreateFile?: (fileCreation: FileCreation) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export default function ChatInterface({ currentFile, currentFileContent, onApplyEdit, onCreateFile, collapsed = false, onToggleCollapse }: ChatInterfaceProps) {
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Hello! I'm your AI coding assistant. I have access to your project files and can help you with coding tasks. How can I help you today?",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showSessionList, setShowSessionList] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileContextSent = useRef(false);

  // Initialize session on mount
  useEffect(() => {
    const savedSessions = getChatSessions();
    setSessions(savedSessions);
    
    if (savedSessions.length > 0) {
      // Load most recent session
      const mostRecent = savedSessions.sort((a, b) => b.updatedAt - a.updatedAt)[0];
      setCurrentSessionId(mostRecent.id);
      setMessages(mostRecent.messages as Message[]);
    } else {
      // Create new session
      const newSession = createNewSession();
      setCurrentSessionId(newSession.id);
      setSessions([newSession]);
    }
  }, []);

  // Save messages to session
  useEffect(() => {
    if (currentSessionId && messages.length > 0) {
      const title = generateSessionTitle(messages);
      const updated = updateSession(currentSessionId, {
        messages: messages as any,
        title,
      });
      setSessions(updated);
    }
  }, [messages, currentSessionId]);

  // Close session list when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (showSessionList && !target.closest('[data-session-list]')) {
        setShowSessionList(false);
      }
    };

    if (showSessionList) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showSessionList]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = { role: "user", content: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    // Prepare file context - only send full context on first message or when current file changes
    const currentFileSystem = getCurrentFileSystem();
    const allFiles = getAllFiles(currentFileSystem);
    let fileContext: {
      summary?: string;
      currentFile?: { path: string; content: string };
      allFiles?: Array<{ path: string; content: string }>;
    } = {};

    // Send file summary on first message
    if (!fileContextSent.current) {
      fileContext.summary = getFileContextSummary();
      fileContext.allFiles = allFiles;
      fileContextSent.current = true;
    }

    // Always include current file if available
    if (currentFile && currentFileContent) {
      fileContext.currentFile = {
        path: currentFile,
        content: currentFileContent,
      };
    }

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [...messages, userMessage],
          fileContext: Object.keys(fileContext).length > 0 ? fileContext : undefined,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to get response");
      }

      const data = await response.json();
      const assistantMessage = data.message;
      
      // Parse code edits from the response
      const edits = currentFile && currentFileContent
        ? parseCodeEdits(assistantMessage, currentFile, currentFileContent)
        : [];

      // Parse file creation requests
      const fileCreations = parseFileCreations(assistantMessage);

      setMessages((prev) => [
        ...prev,
        { 
          role: "assistant", 
          content: assistantMessage,
          edits: edits.length > 0 ? edits : undefined,
          fileCreations: fileCreations.length > 0 ? fileCreations : undefined,
        },
      ]);
    } catch (error) {
      console.error("Error:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Sorry, I encountered an error. Please check your API key in .env.local",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleNewChat = () => {
    const newSession = createNewSession();
    setCurrentSessionId(newSession.id);
    setMessages(newSession.messages as Message[]);
    fileContextSent.current = false;
    setSessions([...sessions, newSession]);
    saveChatSessions([...sessions, newSession]);
  };

  const handleSwitchSession = (sessionId: string) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages as Message[]);
      fileContextSent.current = false; // Reset file context for new session
      setShowSessionList(false);
    }
  };

  const handleDeleteSession = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = deleteSession(sessionId);
    setSessions(updated);
    
    if (sessionId === currentSessionId) {
      // If deleting current session, switch to most recent or create new
      if (updated.length > 0) {
        const mostRecent = updated.sort((a, b) => b.updatedAt - a.updatedAt)[0];
        setCurrentSessionId(mostRecent.id);
        setMessages(mostRecent.messages as Message[]);
      } else {
        handleNewChat();
      }
    }
  };

  const currentSession = sessions.find((s) => s.id === currentSessionId);

  // Collapsed view
  if (collapsed) {
    return (
      <div className="h-full bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col items-center py-4">
        <button
          onClick={onToggleCollapse}
          className="p-2 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition-colors"
          title="Expand Chat"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="mt-4 writing-mode-vertical text-xs font-medium text-zinc-500 dark:text-zinc-400" style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}>
          AI ASSISTANT
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-white dark:bg-zinc-900">
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                className="p-1 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition-colors"
                title="Collapse Chat"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            )}
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              AI ASSISTANT
            </h2>
          </div>
          <div className="flex items-center gap-2" data-session-list>
            <button
              onClick={() => setShowSessionList(!showSessionList)}
              className="px-2 py-1 text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition-colors"
              title="Chat History"
            >
              📋
            </button>
            <button
              onClick={handleNewChat}
              className="px-2 py-1 text-xs font-medium bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
              title="New Chat"
            >
              + New
            </button>
          </div>
        </div>
        {currentFile && (
          <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 mb-2">
            <span className="w-2 h-2 bg-green-500 rounded-full"></span>
            <span className="truncate" title={currentFile}>
              Active: {currentFile.split("/").pop()}
            </span>
          </div>
        )}
        {currentSession && (
          <div className="text-xs text-zinc-500 dark:text-zinc-500 truncate" title={currentSession.title}>
            {currentSession.title}
          </div>
        )}
        
        {/* Session List Dropdown */}
        {showSessionList && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-lg z-50 max-h-64 overflow-y-auto" style={{ maxHeight: '16rem' }} data-session-list>
            <div className="p-2">
              <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-2 px-2">
                Chat History ({sessions.length})
              </div>
              {sessions
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .map((session) => (
                  <div
                    key={session.id}
                    onClick={() => handleSwitchSession(session.id)}
                    className={`flex items-center justify-between p-2 rounded cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 mb-1 ${
                      session.id === currentSessionId
                        ? "bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800"
                        : ""
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {session.title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-500">
                        {new Date(session.updatedAt).toLocaleDateString()} {new Date(session.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <button
                      onClick={(e) => handleDeleteSession(session.id, e)}
                      className="ml-2 p-1 text-zinc-400 hover:text-red-500 transition-colors"
                      title="Delete session"
                    >
                      ✕
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-4">
        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${
              message.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[80%] rounded-lg px-4 py-3 overflow-x-auto chat-message ${
                message.role === "user"
                  ? "bg-blue-500 text-white"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
              }`}
              style={{ maxWidth: "100%", wordBreak: "break-word", overflowWrap: "break-word" }}
            >
              {message.role === "assistant" ? (
                <div className="prose prose-sm dark:prose-invert max-w-none text-sm min-w-0">
                  {message.edits && message.edits.length > 0 && (
                    <div className="mb-3 space-y-2">
                      <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                        💡 Code Suggestions:
                      </div>
                      {message.edits.map((edit, editIndex) => (
                        <div
                          key={editIndex}
                          className="flex flex-col gap-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800 min-w-0"
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-blue-900 dark:text-blue-100 mb-1">
                                📝 Lines {edit.startLine + 1}-{edit.endLine + 1}
                                {edit.description && `: ${edit.description}`}
                              </p>
                              <div className="bg-zinc-900 dark:bg-zinc-950 rounded p-2 overflow-x-auto w-full">
                                <pre className="text-xs text-green-400 font-mono whitespace-pre overflow-x-auto">
                                  <code className="block">{edit.newCode.split("\n").slice(0, 5).join("\n")}</code>
                                  {edit.newCode.split("\n").length > 5 && (
                                    <span className="text-zinc-500"> ...</span>
                                  )}
                                </pre>
                              </div>
                            </div>
                          </div>
                          {onApplyEdit && (
                            <button
                              onClick={() => onApplyEdit(edit)}
                              className="self-start px-3 py-1.5 text-xs font-medium bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors shadow-sm flex-shrink-0"
                            >
                              ✓ Apply Edit
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {message.fileCreations && message.fileCreations.length > 0 && (
                    <div className="mb-3 space-y-2">
                      <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                        📁 New Files to Create:
                      </div>
                      {message.fileCreations.map((fileCreation, creationIndex) => (
                        <div
                          key={creationIndex}
                          className="flex flex-col gap-2 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800 min-w-0"
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-green-900 dark:text-green-100 mb-1">
                                📄 {fileCreation.filePath}
                                {fileCreation.description && `: ${fileCreation.description}`}
                              </p>
                              <div className="bg-zinc-900 dark:bg-zinc-950 rounded p-2 overflow-x-auto w-full">
                                <pre className="text-xs text-green-400 font-mono whitespace-pre overflow-x-auto">
                                  <code className="block">{fileCreation.content.split("\n").slice(0, 5).join("\n")}</code>
                                  {fileCreation.content.split("\n").length > 5 && (
                                    <span className="text-zinc-500"> ...</span>
                                  )}
                                </pre>
                              </div>
                            </div>
                          </div>
                          {onCreateFile && (
                            <button
                              onClick={() => onCreateFile(fileCreation)}
                              className="self-start px-3 py-1.5 text-xs font-medium bg-green-500 text-white rounded hover:bg-green-600 transition-colors shadow-sm flex-shrink-0"
                            >
                              ✓ Create File
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      code({ node, inline, className, children, ...props }: any) {
                        const match = /language-(\w+)/.exec(className || "");
                        const language = match ? match[1] : "";
                        return !inline && match ? (
                          <div className="my-2 rounded-lg overflow-x-auto -mx-2">
                            <SyntaxHighlighter
                              style={vscDarkPlus}
                              language={language}
                              PreTag="div"
                              customStyle={{
                                margin: 0,
                                borderRadius: "0.5rem",
                                padding: "0.75rem",
                                overflowX: "auto",
                              }}
                              {...props}
                            >
                              {String(children).replace(/\n$/, "")}
                            </SyntaxHighlighter>
                          </div>
                        ) : (
                          <code
                            className={`px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 text-sm font-mono ${
                              message.role === "user" ? "bg-blue-400/30" : ""
                            }`}
                            {...props}
                          >
                            {children}
                          </code>
                        );
                      },
                      p({ children }: any) {
                        return <p className="mb-2 last:mb-0">{children}</p>;
                      },
                      ul({ children }: any) {
                        return <ul className="list-disc list-inside mb-2 space-y-1">{children}</ul>;
                      },
                      ol({ children }: any) {
                        return <ol className="list-decimal list-inside mb-2 space-y-1">{children}</ol>;
                      },
                      li({ children }: any) {
                        return <li className="ml-4">{children}</li>;
                      },
                      strong({ children }: any) {
                        return <strong className="font-semibold">{children}</strong>;
                      },
                      h1({ children }: any) {
                        return <h1 className="text-lg font-bold mb-2">{children}</h1>;
                      },
                      h2({ children }: any) {
                        return <h2 className="text-base font-bold mb-2">{children}</h2>;
                      },
                      h3({ children }: any) {
                        return <h3 className="text-sm font-bold mb-1">{children}</h3>;
                      },
                    }}
                  >
                    {message.content}
                  </ReactMarkdown>
                </div>
              ) : (
                <p className="text-sm whitespace-pre-wrap">{message.content}</p>
              )}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-zinc-100 dark:bg-zinc-800 rounded-lg px-4 py-2">
              <div className="flex gap-1">
                <div className="w-2 h-2 bg-zinc-400 rounded-full animate-bounce" />
                <div className="w-2 h-2 bg-zinc-400 rounded-full animate-bounce" style={{ animationDelay: "0.2s" }} />
                <div className="w-2 h-2 bg-zinc-400 rounded-full animate-bounce" style={{ animationDelay: "0.4s" }} />
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Ask me anything..."
            className="flex-1 px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
            rows={3}
            disabled={isLoading}
          />
          <button
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

