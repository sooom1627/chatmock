"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useEffect,
  type ReactNode,
} from "react";

import type { SearchVarianceFlags } from "@/shared/types/search-variance";

import { useAutoScroll } from "../hooks/use-auto-scroll";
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
  const isDev = process.env.NODE_ENV === "development";
  if (err.name === "AbortError") {
    const base =
      "一定時間内に応答が完了しませんでした。時間をおいて再度お試しください。";
    return isDev ? `${base} (${err.message})` : base;
  }
  const base =
    "応答を取得できませんでした。しばらくしてからもう一度お試しください。";
  return isDev ? `${base} — ${err.message}` : base;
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

type Props = {
  enabledTools?: string[];
  /** 未指定時は API 側で催事・ブランドとも検索揺れ ON */
  searchVariance?: SearchVarianceFlags;
  onMessagesChange?: (messages: UIMessage[]) => void;
  traceSlot?: (messages: UIMessage[]) => ReactNode;
};

export function ChatWindow({
  enabledTools,
  searchVariance,
  onMessagesChange,
  traceSlot,
}: Props) {
  const [draft, setDraft] = useState("");
  const clientTimeoutMs = useMemo(() => parseClientTimeoutMs(), []);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollAnchorRef = useRef<HTMLDivElement>(null);
  const messageSeenAtRef = useRef<Map<string, number>>(new Map());
  const [messageSeenAt, setMessageSeenAt] = useState<Map<string, number>>(
    () => new Map(),
  );

  const enabledToolsRef = useRef(enabledTools);
  useEffect(() => {
    enabledToolsRef.current = enabledTools;
  }, [enabledTools]);

  const searchVarianceRef = useRef(searchVariance);
  useEffect(() => {
    searchVarianceRef.current = searchVariance;
  }, [searchVariance]);

  const clientTimeoutMsRef = useRef(clientTimeoutMs);
  useEffect(() => {
    clientTimeoutMsRef.current = clientTimeoutMs;
  }, [clientTimeoutMs]);

  const onMessagesChangeRef = useRef(onMessagesChange);
  useEffect(() => {
    onMessagesChangeRef.current = onMessagesChange;
  }, [onMessagesChange]);

  /* eslint-disable react-hooks/refs -- DefaultChatTransport の fetch は送信時のみ ref を読む（インスタンスは1つ） */
  const [transport] = useState(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        fetch: async (url, init) => {
          const timeoutSignal = AbortSignal.timeout(clientTimeoutMsRef.current);
          const base = init?.signal;
          const signal =
            base != null
              ? AbortSignal.any([base, timeoutSignal])
              : timeoutSignal;

          const bodyObj =
            init?.body != null
              ? (JSON.parse(init.body as string) as object)
              : {};
          const patchedBody = JSON.stringify({
            ...bodyObj,
            ...(enabledToolsRef.current != null
              ? { enabledTools: enabledToolsRef.current }
              : {}),
            ...(searchVarianceRef.current != null
              ? { searchVariance: searchVarianceRef.current }
              : {}),
          });
          return fetch(url, { ...init, signal, body: patchedBody });
        },
      }),
  );
  /* eslint-enable react-hooks/refs */

  const { messages, sendMessage, status, error, clearError } = useChat({
    onError:
      process.env.NODE_ENV === "development"
        ? (e) => {
            console.error("[support-chat] useChat error", e);
          }
        : undefined,
    transport,
  });

  useEffect(() => {
    onMessagesChangeRef.current?.(messages);
  }, [messages]);

  useLayoutEffect(() => {
    const now = Date.now();
    const map = messageSeenAtRef.current;
    let addedNewId = false;
    for (const m of messages) {
      if (!map.has(m.id)) {
        map.set(m.id, now);
        addedNewId = true;
      }
    }
    if (!addedNewId) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      setMessageSeenAt(new Map(map));
    });
    return () => cancelAnimationFrame(frame);
  }, [messages]);

  useAutoScroll(messages, scrollContainerRef, scrollAnchorRef);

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

  const chatSection = (
    <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-400 dark:bg-sky-500"
          aria-hidden
        />
        <h1 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          サポートチャット
        </h1>
      </header>

      <div
        ref={scrollContainerRef}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-5"
      >
        <div className="mx-auto max-w-2xl">
          <MessageList
            messages={messages}
            showTyping={showTyping}
            messageSeenAt={messageSeenAt}
          />
          <div ref={scrollAnchorRef} />
        </div>
      </div>

      <footer className="shrink-0 border-t border-zinc-200 bg-white px-4 pb-3 pt-2 dark:border-zinc-800 dark:bg-zinc-950">
        {displayError ? (
          <p className="mb-2 text-center text-sm text-red-600 dark:text-red-400">
            {displayError}
          </p>
        ) : null}
        <div className="mx-auto max-w-2xl">
          <ChatInput
            value={draft}
            onChange={setDraft}
            onSubmit={send}
            disabled={busy}
          />
        </div>
        <p className="mx-auto mt-3 max-w-2xl text-center text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
          回答は参考情報です。重要な判断は公式ドキュメントや担当者にご確認ください。
        </p>
      </footer>
    </section>
  );

  if (traceSlot != null) {
    return (
      <div className="flex h-full min-h-0 min-w-0 flex-1 overflow-hidden">
        {chatSection}
        <div className="w-[360px] shrink-0 overflow-hidden">
          {traceSlot(messages)}
        </div>
      </div>
    );
  }

  return chatSection;
}
