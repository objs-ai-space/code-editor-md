"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";

interface MarkdownPreviewProps {
  content: string;
}

export default function MarkdownPreview({ content }: MarkdownPreviewProps) {
  return (
    <div className="h-full overflow-y-auto bg-white dark:bg-zinc-900 p-6 prose prose-sm dark:prose-invert max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ node, inline, className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || "");
            const language = match ? match[1] : "";
            return !inline && match ? (
              <div className="my-4 rounded-lg overflow-hidden">
                <SyntaxHighlighter
                  style={vscDarkPlus}
                  language={language}
                  PreTag="div"
                  className="!m-0 rounded-lg"
                  {...props}
                >
                  {String(children).replace(/\n$/, "")}
                </SyntaxHighlighter>
              </div>
            ) : (
              <code
                className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 text-sm font-mono"
                {...props}
              >
                {children}
              </code>
            );
          },
          h1({ children }: any) {
            return <h1 className="text-3xl font-bold mt-6 mb-4 border-b border-zinc-200 dark:border-zinc-700 pb-2">{children}</h1>;
          },
          h2({ children }: any) {
            return <h2 className="text-2xl font-bold mt-5 mb-3 border-b border-zinc-200 dark:border-zinc-700 pb-1">{children}</h2>;
          },
          h3({ children }: any) {
            return <h3 className="text-xl font-bold mt-4 mb-2">{children}</h3>;
          },
          p({ children }: any) {
            return <p className="mb-4 leading-7">{children}</p>;
          },
          ul({ children }: any) {
            return <ul className="list-disc list-inside mb-4 space-y-1 ml-4">{children}</ul>;
          },
          ol({ children }: any) {
            return <ol className="list-decimal list-inside mb-4 space-y-1 ml-4">{children}</ol>;
          },
          li({ children }: any) {
            return <li className="mb-1">{children}</li>;
          },
          blockquote({ children }: any) {
            return (
              <blockquote className="border-l-4 border-zinc-300 dark:border-zinc-600 pl-4 my-4 italic text-zinc-600 dark:text-zinc-400">
                {children}
              </blockquote>
            );
          },
          a({ href, children }: any) {
            return (
              <a
                href={href}
                className="text-blue-600 dark:text-blue-400 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                {children}
              </a>
            );
          },
          table({ children }: any) {
            return (
              <div className="overflow-x-auto my-4">
                <table className="min-w-full border border-zinc-200 dark:border-zinc-700 rounded-lg">
                  {children}
                </table>
              </div>
            );
          },
          th({ children }: any) {
            return (
              <th className="px-4 py-2 bg-zinc-100 dark:bg-zinc-800 border-b border-zinc-200 dark:border-zinc-700 font-semibold text-left">
                {children}
              </th>
            );
          },
          td({ children }: any) {
            return (
              <td className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-700">
                {children}
              </td>
            );
          },
        }}
      >
        {content || "*No content to preview*"}
      </ReactMarkdown>
    </div>
  );
}

