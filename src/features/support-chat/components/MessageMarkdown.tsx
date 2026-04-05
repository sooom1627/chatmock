"use client";

import { useCallback, useState } from "react";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

function CopyCodeButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }, [text]);

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-zinc-700 hover:text-zinc-200"
      aria-label={copied ? "コピーしました" : "コードをコピー"}
    >
      {copied ? (
        <span>コピーしました</span>
      ) : (
        <>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-3.5 w-3.5"
            aria-hidden
          >
            <path d="M7 3.5A1.5 1.5 0 0 1 8.5 2h3.879a1.5 1.5 0 0 1 1.06.44l3.122 3.12A1.5 1.5 0 0 1 17 6.622V12.5a1.5 1.5 0 0 1-1.5 1.5h-1v-3.379a3 3 0 0 0-.879-2.121L10.5 5.379A3 3 0 0 0 8.379 4.5H7v-1Z" />
            <path d="M4.5 6A1.5 1.5 0 0 0 3 7.5v9A1.5 1.5 0 0 0 4.5 18h7a1.5 1.5 0 0 0 1.5-1.5v-5.379a1.5 1.5 0 0 0-.44-1.06L9.44 6.439A1.5 1.5 0 0 0 8.378 6H4.5Z" />
          </svg>
          <span>コピー</span>
        </>
      )}
    </button>
  );
}

// ReactMarkdownがpreに渡すchildren（通常は<code>...</code>要素）からテキストを抽出する
function extractText(children: React.ReactNode): string {
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(extractText).join("");
  if (children && typeof children === "object" && "props" in children) {
    const el = children as React.ReactElement<{ children?: React.ReactNode }>;
    return extractText(el.props.children);
  }
  return "";
}

const markdownComponents: Components = {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  a: ({ node, children, ...props }) => (
    <a
      {...props}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-600 underline underline-offset-2 decoration-blue-500/70 transition-colors hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
    >
      {children}
    </a>
  ),
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  pre: ({ node, children, ...props }) => {
    const codeText = extractText(children);
    return (
      <div className="group relative my-4 overflow-hidden rounded-xl bg-zinc-900 dark:bg-black">
        <div className="flex items-center justify-between bg-zinc-800 px-4 py-1.5 dark:bg-zinc-900">
          <span className="text-[11px] font-medium text-zinc-400">コード</span>
          <CopyCodeButton text={codeText} />
        </div>
        <div className="overflow-x-auto p-4 text-[13px] leading-snug text-zinc-100">
          <pre {...props} className="m-0 bg-transparent p-0">
            {children}
          </pre>
        </div>
      </div>
    );
  },
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  code: ({ node, className, children, ...props }) => {
    const isInline = !className?.includes("language-");
    if (isInline) {
      return (
        <code
          {...props}
          className="rounded-md bg-zinc-200/60 px-1.5 py-0.5 text-[0.9em] font-medium text-pink-600 dark:bg-zinc-800/60 dark:text-pink-400"
        >
          {children}
        </code>
      );
    }
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  },
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  table: ({ node, children, ...props }) => (
    <div className="my-4 w-full overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
      <table className="m-0 w-full text-left text-sm" {...props}>
        {children}
      </table>
    </div>
  ),
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  th: ({ node, children, ...props }) => (
    <th
      className="border-b border-zinc-200 bg-zinc-100/50 px-4 py-2 font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100"
      {...props}
    >
      {children}
    </th>
  ),
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  td: ({ node, children, ...props }) => (
    <td
      className="border-b border-zinc-200 px-4 py-2 last:border-0 dark:border-zinc-700"
      {...props}
    >
      {children}
    </td>
  ),
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  blockquote: ({ node, children, ...props }) => (
    <blockquote
      className="my-4 border-l-4 border-zinc-300 bg-zinc-50 py-2 pl-4 pr-4 italic text-zinc-700 dark:border-zinc-600 dark:bg-zinc-900/50 dark:text-zinc-400"
      {...props}
    >
      {children}
    </blockquote>
  ),
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  hr: ({ node, ...props }) => (
    <hr className="my-6 border-zinc-200 dark:border-zinc-800" {...props} />
  ),
};

type Props = {
  text: string;
};

export function MessageMarkdown({ text }: Props) {
  return (
    <div className="prose prose-zinc max-w-none text-[15px] leading-relaxed dark:prose-invert prose-p:my-3 prose-p:first:mt-0 prose-p:last:mb-0 prose-headings:mb-3 prose-headings:mt-6 prose-headings:first:mt-0 prose-ul:my-3 prose-ol:my-3 prose-li:my-1">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
