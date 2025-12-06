"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import * as Babel from "@babel/standalone";
import { GOMOKU_CODE } from "./games";

interface CodeRunnerProps {
  markdownContent: string;
  onContentChange?: (newContent: string) => void;
  defaultCode?: string;
  correspondingCodeFile?: string | null; // Explicitly track if we have a corresponding code file
}

export default function CodeRunner({
  markdownContent, 
  onContentChange,
  defaultCode = GOMOKU_CODE,
  correspondingCodeFile = null
}: CodeRunnerProps) {
  const [code, setCode] = useState(defaultCode);
  const [error, setError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [iframeSrc, setIframeSrc] = useState<string>("");
  const [output, setOutput] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const lastContentRef = useRef<string>(markdownContent);
  const lastCorrespondingCodeFileRef = useRef<string | null>(correspondingCodeFile);
  const lastContentFirstLineRef = useRef<string>(markdownContent.split('\n')[0] || '');

  // Extract JSX code from markdown code blocks or use content directly for JSX/TSX
  const extractCodeFromContent = useCallback((content: string): string => {
    // Check if content looks like JSX/TSX (starts with JSX-like syntax)
    if (content.trim().startsWith('<') || content.trim().startsWith('import ') || content.trim().startsWith('export ')) {
      return content;
    }
    
    // Try to extract JSX code blocks from markdown
    const jsxCodeBlockRegex = /```(?:jsx|tsx|javascript|typescript)?\n([\s\S]*?)```/g;
    const matches = Array.from(content.matchAll(jsxCodeBlockRegex));
    
    if (matches.length > 0) {
      // Use the first JSX code block found
      return matches[0][1].trim();
    }
    
    // If no code blocks found, return default code
    return defaultCode;
  }, [defaultCode]);

  // Update code when correspondingCodeFile is provided
  useEffect(() => {
    if (correspondingCodeFile && correspondingCodeFile.trim() !== '') {
      // Check if this is a different file (code changed significantly)
      const isDifferentFile = lastCorrespondingCodeFileRef.current !== correspondingCodeFile;
      lastCorrespondingCodeFileRef.current = correspondingCodeFile;
      setCode(correspondingCodeFile);
      
      // If switching to a different file, mark for rerun
      if (isDifferentFile && mounted) {
        shouldRerunRef.current = true;
        hasAutoRunRef.current = false;
      }
    } else {
      lastCorrespondingCodeFileRef.current = null;
    }
  }, [correspondingCodeFile, mounted]);

  // Update code when markdownContent changes (but only if no corresponding code file is provided)
  useEffect(() => {
    // If we have a corresponding code file, don't extract from markdown
    if (correspondingCodeFile) {
      return;
    }
    
    // Check if first line changed (indicates different file)
    const firstLine = markdownContent.split('\n')[0] || '';
    const isDifferentFile = firstLine !== lastContentFirstLineRef.current && 
      firstLine.trim() !== '' && lastContentFirstLineRef.current.trim() !== '';
    
    if (isDifferentFile) {
      lastContentFirstLineRef.current = firstLine;
    }
    
    const extractedCode = extractCodeFromContent(markdownContent);
    setCode(prevCode => {
      // Only update if the extracted code is different and not empty
      if (extractedCode !== prevCode && extractedCode.trim() !== '') {
        // If switching to a different file, mark for rerun
        if (isDifferentFile && mounted) {
          shouldRerunRef.current = true;
          hasAutoRunRef.current = false;
        }
        return extractedCode;
      }
      return prevCode;
    });
  }, [markdownContent, extractCodeFromContent, correspondingCodeFile, mounted]);

  // Generate the iframe HTML with bidirectional sync support
  const generateIframeContent = useCallback((transpiledCode: string, content: string) => {
    const escapedContent = JSON.stringify(content);

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { 
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f8f9fa;
      min-height: 100vh;
    }
    #root { min-height: 100vh; }
    .error { 
      color: #ef4444; 
      background: #fef2f2; 
      padding: 16px; 
      border-radius: 8px; 
      margin: 16px;
      border: 1px solid #fecaca;
      font-family: monospace;
      font-size: 12px;
      white-space: pre-wrap;
    }
    .loading {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
      color: #666;
    }
  </style>
</head>
<body>
  <div id="root"><div class="loading">Loading...</div></div>
  <script>
    (function() {
      // Reactive content - will be updated via postMessage
      var content = ${escapedContent};
      var contentListeners = [];
      
      // Subscribe to content changes
      function onContentChange(callback) {
        contentListeners.push(callback);
        return function() {
          contentListeners = contentListeners.filter(function(cb) { return cb !== callback; });
        };
      }
      
      // Update content and notify listeners
      function updateContent(newContent) {
        content = newContent;
        // Update the window.content property for direct access
        if (window.content !== newContent) {
          Object.defineProperty(window, 'content', {
            get: function() { return content; },
            set: function(val) { setContent(val); },
            enumerable: true,
            configurable: true
          });
        }
        // Notify all listeners (including useContent hook)
        contentListeners.forEach(function(cb) { 
          try { 
            cb(newContent); 
          } catch(e) { 
            console.error('Content listener error:', e); 
          } 
        });
      }
      
      // Listen for content updates from parent
      window.addEventListener('message', function(event) {
        if (event.data && event.data.type === 'contentUpdate') {
          console.log('[Iframe] Received content update from parent');
          updateContent(event.data.content);
        }
      });
      
      // Console capture
      var logs = [];
      var originalConsole = { log: console.log, error: console.error, warn: console.warn };
      
      function sendLogs() {
        try {
          window.parent.postMessage({ type: 'console', logs: logs.slice() }, '*');
        } catch(e) {}
      }
      
      console.log = function() {
        var args = Array.prototype.slice.call(arguments);
        var msg = args.map(function(a) { 
          return typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a); 
        }).join(' ');
        logs.push(msg);
        sendLogs();
        originalConsole.log.apply(console, arguments);
      };
      
      console.error = function() {
        var args = Array.prototype.slice.call(arguments);
        var msg = 'ERROR: ' + args.map(function(a) { 
          return typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a); 
        }).join(' ');
        logs.push(msg);
        sendLogs();
        originalConsole.error.apply(console, arguments);
      };

      // API for user code - sends content update to parent
      function setContent(newContent) {
        content = newContent;
        try {
          window.parent.postMessage({ type: 'setContent', content: newContent }, '*');
        } catch(e) {
          console.error('Failed to update content:', e.message);
        }
      }
      
      // Hook to use content reactively in React components
      function useContent() {
        var _React = React;
        var _useState = _React.useState(content);
        var state = _useState[0];
        var setState = _useState[1];
        
        _React.useEffect(function() {
          return onContentChange(function(newContent) {
            setState(newContent);
          });
        }, []);
        
        return state;
      }
      
      // Make content reactive for the user code
      Object.defineProperty(window, 'content', {
        get: function() { return content; },
        set: function(val) { setContent(val); }
      });

      function render(element) {
        try {
          if (typeof React === 'undefined' || typeof ReactDOM === 'undefined') {
            throw new Error('React not loaded yet. Try clicking Run again.');
          }
          var root = ReactDOM.createRoot(document.getElementById('root'));
          root.render(element);
        } catch (err) {
          document.getElementById('root').innerHTML = '<div class="error">Render Error: ' + err.message + '</div>';
          console.error('Render failed:', err.message);
        }
      }

      // Wait for React to load, then execute
      function waitForReact(callback, maxWait) {
        var waited = 0;
        var interval = setInterval(function() {
          waited += 50;
          if (typeof React !== 'undefined' && typeof ReactDOM !== 'undefined') {
            clearInterval(interval);
            callback();
          } else if (waited >= maxWait) {
            clearInterval(interval);
            document.getElementById('root').innerHTML = '<div class="error">Failed to load React. Check network connection.</div>';
          }
        }, 50);
      }

      waitForReact(function() {
        try {
          // Make useContent available globally
          window.useContent = useContent;
          window.onContentChange = onContentChange;
          
          ${transpiledCode}
        } catch (err) {
          document.getElementById('root').innerHTML = '<div class="error">Execution Error: ' + err.message + '</div>';
          window.parent.postMessage({ type: 'error', message: err.message }, '*');
        }
      }, 5000);
    })();
  </script>
</body>
</html>`;
  }, []);

  // Handle messages from iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'object') return;
      
      if (event.data.type === 'setContent' && onContentChange) {
        lastContentRef.current = event.data.content;
        onContentChange(event.data.content);
      } else if (event.data.type === 'console') {
        setOutput(event.data.logs || []);
      } else if (event.data.type === 'error') {
        setError(event.data.message);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onContentChange]);

  // Send content updates to iframe when markdownContent changes from editor
  useEffect(() => {
    if (iframeRef.current && iframeSrc && markdownContent !== lastContentRef.current) {
      lastContentRef.current = markdownContent;
      
      // Wait for iframe to be ready
      const sendUpdate = () => {
        try {
          const iframeWindow = iframeRef.current?.contentWindow;
          if (iframeWindow) {
            console.log('[CodeRunner] Sending content update to iframe');
            iframeWindow.postMessage({
              type: 'contentUpdate',
              content: markdownContent
            }, '*');
          }
        } catch (e) {
          console.error('[CodeRunner] Failed to send content update to iframe:', e);
        }
      };
      
      // Try immediately, and also after a short delay to ensure iframe is ready
      sendUpdate();
      const timeout = setTimeout(sendUpdate, 100);
      
      return () => clearTimeout(timeout);
    }
  }, [markdownContent, iframeSrc]);

  // Run the code
  const runCode = useCallback(() => {
    setError(null);
    setOutput([]);
    setIsRunning(true);

    try {
      console.log('[CodeRunner] Transpiling code...');
      
      // Transpile with Babel
      const result = Babel.transform(code, {
        presets: ['react'],
        filename: 'userCode.jsx',
      });

      if (!result.code) {
        throw new Error('Transpilation failed - no output');
      }

      console.log('[CodeRunner] Transpiled successfully');

      // Generate iframe content
      const htmlContent = generateIframeContent(result.code, markdownContent);
      
      // Create a blob URL for the iframe
      const blob = new Blob([htmlContent], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      
      // Clean up old blob URL
      if (iframeSrc && iframeSrc.startsWith('blob:')) {
        URL.revokeObjectURL(iframeSrc);
      }
      
      lastContentRef.current = markdownContent;
      setIframeSrc(url);
      console.log('[CodeRunner] Iframe updated with new content');
      
    } catch (err: any) {
      console.error('[CodeRunner] Error:', err);
      setError(err.message || 'Failed to transpile code');
    } finally {
      setIsRunning(false);
    }
  }, [code, markdownContent, generateIframeContent, iframeSrc]);

  // Set mounted state
  useEffect(() => {
    setMounted(true);
  }, []);

  // Track when we need to trigger rerun due to file switch
  const shouldRerunRef = useRef(false);
  
  // Auto-run on mount or when code changes due to file switch
  const hasAutoRunRef = useRef(false);
  useEffect(() => {
    if (mounted && code) {
      // If we need to rerun (file switch) or haven't run yet
      if (shouldRerunRef.current || !hasAutoRunRef.current) {
        hasAutoRunRef.current = true;
        shouldRerunRef.current = false;
        const timer = setTimeout(() => {
          console.log('[CodeRunner] Auto-running code...');
          runCode();
        }, 100);
        return () => clearTimeout(timer);
      }
    }
  }, [mounted, code, runCode]);

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      if (iframeSrc && iframeSrc.startsWith('blob:')) {
        URL.revokeObjectURL(iframeSrc);
      }
    };
  }, [iframeSrc]);

  return (
    <div className="h-full flex flex-col bg-zinc-900">
      {/* Toolbar */}
      <div className="h-10 border-b border-zinc-700 bg-zinc-800 flex items-center justify-between px-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-zinc-400">Code Mode</span>
          <span className="px-1.5 py-0.5 text-[10px] bg-blue-600 text-white rounded">JSX</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowPreview(!showPreview)}
            className="px-2 py-1 text-xs font-medium bg-zinc-700 text-zinc-300 rounded hover:bg-zinc-600 transition-colors flex items-center gap-1"
            title={showPreview ? "Show Code Editor" : "Show Preview"}
          >
            {showPreview ? (
              <>
                <span>📝</span>
                Code
              </>
            ) : (
              <>
                <span>👁️</span>
                Preview
              </>
            )}
          </button>
          <button
            onClick={runCode}
            disabled={isRunning}
            className="px-3 py-1 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center gap-1"
          >
            {isRunning ? (
              <>
                <span className="animate-spin">⟳</span>
                Running...
              </>
            ) : (
              <>
                ▶ Run
              </>
            )}
          </button>
        </div>
      </div>

      {/* Single Column: Code Editor OR Preview */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {showPreview ? (
          <>
            {/* Preview View */}
            <div className="h-6 border-b border-zinc-700 bg-zinc-800 flex items-center px-3">
              <span className="text-[10px] font-medium text-zinc-500">preview</span>
              <span className="ml-2 text-[10px] text-green-500">● live sync</span>
            </div>
            <div className="flex-1 bg-white overflow-hidden relative">
              {iframeSrc ? (
                <iframe
                  ref={iframeRef}
                  src={iframeSrc}
                  title="Code Preview"
                  sandbox="allow-scripts allow-same-origin"
                  className="w-full h-full border-0"
                />
              ) : (
                <div className="flex items-center justify-center h-full text-zinc-400 text-sm">
                  Click "Run" to execute code
                </div>
              )}
            </div>
            {output.length > 0 && (
              <div className="h-24 border-t border-zinc-700 bg-zinc-950 overflow-y-auto">
                <div className="px-3 py-1 border-b border-zinc-800 bg-zinc-900">
                  <span className="text-[10px] font-medium text-zinc-500">Console ({output.length})</span>
                </div>
                <div className="p-2 font-mono text-xs text-zinc-300">
                  {output.map((log, i) => (
                    <div key={i} className="py-0.5">{log}</div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Code Editor View */}
            <div className="h-6 border-b border-zinc-700 bg-zinc-800 flex items-center px-3">
              <span className="text-[10px] font-medium text-zinc-500">editor.jsx</span>
            </div>
            <div className="flex-1 flex flex-col overflow-hidden">
              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    runCode();
                  }
                }}
                className="flex-1 bg-zinc-950 text-zinc-100 font-mono text-xs p-4 resize-none outline-none overflow-auto"
                placeholder="Write your code here..."
                spellCheck={false}
              />
              {error && (
                <div className="px-3 py-2 bg-red-900/50 border-t border-red-800 text-red-300 text-xs">
                  <span className="font-semibold">Error:</span> {error}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
