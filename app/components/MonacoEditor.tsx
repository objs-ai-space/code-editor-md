"use client";

import { Editor } from "@monaco-editor/react";
import { useState, useEffect, useRef } from "react";

interface MonacoEditorProps {
  value?: string;
  defaultValue?: string;
  language?: string;
  onChange?: (value: string | undefined) => void;
  height?: string;
  fontSize?: number;
}

export default function MonacoEditor({
  value: controlledValue,
  defaultValue = "// Welcome to Monaco Editor\nfunction hello() {\n  console.log('Hello, World!');\n}",
  language = "typescript",
  onChange,
  height = "600px",
  fontSize = 12,
}: MonacoEditorProps) {
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [editorHeight, setEditorHeight] = useState(height);
  const containerRef = useRef<HTMLDivElement>(null);
  const value = controlledValue !== undefined ? controlledValue : internalValue;

  useEffect(() => {
    if (height === "100%" && containerRef.current) {
      const updateHeight = () => {
        if (containerRef.current) {
          setEditorHeight(`${containerRef.current.offsetHeight}px`);
        }
      };
      updateHeight();
      window.addEventListener("resize", updateHeight);
      return () => window.removeEventListener("resize", updateHeight);
    } else {
      setEditorHeight(height);
    }
  }, [height]);

  const handleEditorChange = (val: string | undefined) => {
    if (controlledValue === undefined) {
      setInternalValue(val || "");
    }
    onChange?.(val);
  };

  return (
    <div
      ref={containerRef}
      className="w-full h-full border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden"
    >
      <Editor
        height={editorHeight}
        language={language}
        value={value}
        onChange={handleEditorChange}
        theme="vs-dark"
        options={{
          minimap: { enabled: true },
          fontSize: fontSize,
          lineNumbers: "on",
          roundedSelection: false,
          scrollBeyondLastLine: false,
          readOnly: false,
          automaticLayout: true,
          tabSize: 2,
          wordWrap: "on",
        }}
      />
    </div>
  );
}

