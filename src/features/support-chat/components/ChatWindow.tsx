"use client";

import { useCallback, useState } from "react";

import { postChat } from "../api/post-chat";
import type { ChatMessage } from "../types/chat-message";
import { ChatInput } from "./ChatInput";
import { MessageList } from "./MessageList";

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function ChatWindow() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!text || pending) return;

    const userMessage: ChatMessage = { id: uid(), role: "user", content: text };
    setMessages((m) => [...m, userMessage]);
    setDraft("");
    setError(null);
    setPending(true);

    try {
      const history = [...messages, userMessage].map(({ role, content }) => ({
        role,
        content,
      }));
      const { reply } = await postChat({
        message: text,
        history,
      });
      setMessages((m) => [
        ...m,
        { id: uid(), role: "assistant", content: reply },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "送信に失敗しました");
    } finally {
      setPending(false);
    }
  }, [draft, messages, pending]);

  return (
    <section className="flex w-full max-w-2xl flex-col gap-4">
      <header>
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          サポートチャット
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          質問を入力して送信してください（モック: API 接続後に応答が返ります）。
        </p>
      </header>
      <div className="flex h-full min-h-[320px] flex-col gap-4">
        <MessageList messages={messages} />
        {error ? (
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : null}
        <ChatInput
          value={draft}
          onChange={setDraft}
          onSubmit={send}
          disabled={pending}
        />
      </div>
    </section>
  );
}
