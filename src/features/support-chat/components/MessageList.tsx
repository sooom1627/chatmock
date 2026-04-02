"use client";

import type { ChatMessage } from "../types/chat-message";

type Props = {
  messages: ChatMessage[];
};

export function MessageList({ messages }: Props) {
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
          <p className="mt-1 whitespace-pre-wrap">{m.content}</p>
        </li>
      ))}
    </ul>
  );
}
