"use client";

import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const markdownComponents: Components = {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- react-markdown passes `node`; do not forward to DOM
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
};

type Props = {
  text: string;
};

export function MessageMarkdown({ text }: Props) {
  return (
    <div className="prose prose-sm max-w-none dark:prose-invert prose-p:my-2 prose-p:first:mt-0 prose-p:last:mb-0 prose-ul:my-2 prose-ol:my-2 prose-headings:mb-2 prose-headings:mt-3 prose-headings:first:mt-0">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
