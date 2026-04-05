"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import { useMemo, useState } from "react";

import { ChatInput } from "./ChatInput";
import { MessageList } from "./MessageList";

const DEFAULT_CLIENT_TIMEOUT_MS = 120_000;

function parseClientTimeoutMs(): number {
  const raw = process.env.NEXT_PUBLIC_CHAT_CLIENT_TIMEOUT_MS;
  if (raw === undefined || raw === "") {
    return DEFAULT_CLIENT_TIMEOUT_MS;
  }
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 1 ? n : DEFAULT_CLIENT_TIMEOUT_MS;
}

function friendlyChatError(err: Error | undefined): string | null {
  if (!err) {
    return null;
  }
  if (err.name === "AbortError") {
    return "一定時間内に応答が完了しませんでした。時間をおいて再度お試しください。";
  }
  return "応答を取得できませんでした。しばらくしてからもう一度お試しください。";
}

function textFromMessage(message: UIMessage | undefined): string {
  if (!message) {
    return "";
  }
  return message.parts
    .filter(
      (p): p is { type: "text"; text: string } =>
        p.type === "text" && typeof (p as { text?: unknown }).text === "string",
    )
    .map((p) => p.text)
    .join("");
}

export function ChatWindow() {
  const [draft, setDraft] = useState("");
  const clientTimeoutMs = useMemo(() => parseClientTimeoutMs(), []);

  const { messages, sendMessage, status, error, clearError } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      fetch: async (url, init) => {
        const timeoutSignal = AbortSignal.timeout(clientTimeoutMs);
        const base = init?.signal;
        const signal =
          base != null
            ? AbortSignal.any([base, timeoutSignal])
            : timeoutSignal;
        return fetch(url, { ...init, signal });
      },
    }),
  });

  const busy = status === "submitted" || status === "streaming";

  const last = messages[messages.length - 1];
  const awaitingFirstToken =
    last == null ||
    last.role === "user" ||
    (last.role === "assistant" && textFromMessage(last).trim() === "");
  const showTyping = busy && awaitingFirstToken;

  const send = () => {
    const text = draft.trim();
    if (!text || busy) {
      return;
    }
    clearError();
    setDraft("");
    void sendMessage({ text });
  };

  const displayError = friendlyChatError(error);

  return (
    <section className="flex w-full max-w-2xl flex-col gap-4">
      <header>
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          サポートチャット
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          質問を入力して送信してください。回答はストリーミングで表示されます。
        </p>
      </header>
      <div className="flex h-full min-h-[320px] flex-col gap-4">
        <MessageList messages={messages} showTyping={showTyping} />
        {displayError ? (
          <p className="text-sm text-red-600 dark:text-red-400">
            {displayError}
          </p>
        ) : null}
        <ChatInput
          value={draft}
          onChange={setDraft}
          onSubmit={send}
          disabled={busy}
        />
      </div>
    </section>
  );
}
