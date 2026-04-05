"use client";

import type { UIMessage } from "ai";

import { MessageMarkdown } from "./MessageMarkdown";

type Props = {
  messages: UIMessage[];
  showTyping: boolean;
};

function textFromMessage(message: UIMessage): string {
  return message.parts
    .filter(
      (p): p is { type: "text"; text: string } =>
        p.type === "text" && typeof (p as { text?: unknown }).text === "string",
    )
    .map((p) => p.text)
    .join("");
}

function AssistantIcon() {
  return (
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-200 dark:bg-zinc-700">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        className="h-4 w-4 text-zinc-600 dark:text-zinc-300"
      >
        <path
          fillRule="evenodd"
          d="M10 2a6 6 0 0 0-6 6c0 1.887-.454 3.665-1.257 5.234a.75.75 0 0 0 .515 1.076 32.91 32.91 0 0 0 3.256.508 3.5 3.5 0 0 0 6.972 0 32.903 32.903 0 0 0 3.256-.508.75.75 0 0 0 .515-1.076A11.448 11.448 0 0 1 16 8a6 6 0 0 0-6-6ZM8.05 14.943a33.54 33.54 0 0 0 3.9 0 2 2 0 0 1-3.9 0Z"
          clipRule="evenodd"
        />
      </svg>
    </div>
  );
}

function TypingDots() {
  return (
    <div className="flex items-center gap-1 py-1">
      <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 dark:bg-zinc-500 [animation-delay:-0.3s]" />
      <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 dark:bg-zinc-500 [animation-delay:-0.15s]" />
      <span className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 dark:bg-zinc-500" />
    </div>
  );
}

export function MessageList({ messages, showTyping }: Props) {
  return (
    <div className="flex flex-col gap-4">
      {messages.map((m) =>
        m.role === "user" ? (
          <div key={m.id} className="flex justify-end">
            <div className="max-w-[80%] rounded-2xl rounded-br-md bg-blue-600 px-4 py-2.5 text-sm text-white shadow-sm dark:bg-blue-500">
              <p className="whitespace-pre-wrap leading-relaxed">
                {textFromMessage(m)}
              </p>
            </div>
          </div>
        ) : (
          <div key={m.id} className="flex items-start gap-2.5">
            <AssistantIcon />
            <div className="max-w-[80%] rounded-2xl rounded-tl-md bg-zinc-100 px-4 py-2.5 text-sm shadow-sm dark:bg-zinc-800">
              <MessageMarkdown text={textFromMessage(m)} />
            </div>
          </div>
        ),
      )}
      {showTyping ? (
        <div className="flex items-start gap-2.5">
          <AssistantIcon />
          <div className="rounded-2xl rounded-tl-md bg-zinc-100 px-4 py-2.5 shadow-sm dark:bg-zinc-800">
            <TypingDots />
          </div>
        </div>
      ) : null}
    </div>
  );
}
