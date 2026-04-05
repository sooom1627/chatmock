"use client";

import type { UIMessage } from "ai";

import { MessageMarkdown } from "./MessageMarkdown";

type Props = {
  messages: UIMessage[];
  /** 送信直後〜最初のトークンまでの待機行 */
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

export function MessageList({ messages, showTyping }: Props) {
  return (
    <ul className="flex flex-col gap-3">
      {messages.map((m) => (
        <li
          key={m.id}
          className={`rounded-lg px-3 py-2 text-sm ${
            m.role === "user"
              ? "ml-8 bg-zinc-200 dark:bg-zinc-800"
              : "mr-8 bg-zinc-100 dark:bg-zinc-900"
          }`}
        >
          <span className="text-xs font-medium uppercase text-zinc-500">
            {m.role}
          </span>
          {m.role === "assistant" ? (
            <MessageMarkdown text={textFromMessage(m)} />
          ) : (
            <p className="mt-1 whitespace-pre-wrap">{textFromMessage(m)}</p>
          )}
        </li>
      ))}
      {showTyping ? (
        <li className="mr-8 rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">
          <span className="text-xs font-medium uppercase text-zinc-500">
            assistant
          </span>
          <p className="mt-1 text-zinc-500 italic dark:text-zinc-400">
            回答を準備しています…
          </p>
        </li>
      ) : null}
    </ul>
  );
}
