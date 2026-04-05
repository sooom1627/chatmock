"use client";

import type { SourceUrlUIPart, UIMessage } from "ai";
import { useCallback, useState, useSyncExternalStore } from "react";

import { MessageMarkdown } from "./MessageMarkdown";
import { SourceList } from "./SourceList";

const ASSISTANT_DISPLAY_NAME = "サポート";
const USER_DISPLAY_NAME = "私";

const rtf = new Intl.RelativeTimeFormat("ja", { numeric: "auto" });

function formatSeenAgo(seenAtMs: number, nowMs: number): string {
  if (nowMs <= 0) {
    return "たった今";
  }
  const sec = Math.round((nowMs - seenAtMs) / 1000);
  if (sec < 45) {
    return "たった今";
  }
  const min = Math.floor(sec / 60);
  if (min < 60) {
    return rtf.format(-min, "minute");
  }
  const hour = Math.floor(min / 60);
  if (hour < 24) {
    return rtf.format(-hour, "hour");
  }
  const day = Math.floor(hour / 24);
  if (day < 7) {
    return rtf.format(-day, "day");
  }
  const week = Math.floor(day / 7);
  if (week < 5) {
    return rtf.format(-week, "week");
  }
  const month = Math.floor(day / 30);
  return rtf.format(-month, "month");
}

const TICK_MS = 60_000;

type ClockStore = {
  nowMs: number;
  listeners: Set<() => void>;
  intervalId: number | null;
};

const clockStore: ClockStore = {
  nowMs: 0,
  listeners: new Set(),
  intervalId: null,
};

function getClockSnapshot(): number {
  return clockStore.nowMs;
}

function subscribeClock(onStoreChange: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }
  clockStore.listeners.add(onStoreChange);
  if (clockStore.intervalId === null) {
    clockStore.nowMs = Date.now();
    clockStore.intervalId = window.setInterval(() => {
      clockStore.nowMs = Date.now();
      for (const l of clockStore.listeners) {
        l();
      }
    }, TICK_MS);
  }
  return () => {
    clockStore.listeners.delete(onStoreChange);
    if (clockStore.listeners.size === 0 && clockStore.intervalId !== null) {
      window.clearInterval(clockStore.intervalId);
      clockStore.intervalId = null;
    }
  };
}

function useTickingNow() {
  return useSyncExternalStore(
    subscribeClock,
    getClockSnapshot,
    () => 0,
  );
}

type Props = {
  messages: UIMessage[];
  showTyping: boolean;
  messageSeenAt: Map<string, number>;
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

function sourceUrlPartsFromMessage(message: UIMessage): SourceUrlUIPart[] {
  return message.parts.filter(
    (p): p is SourceUrlUIPart => p.type === "source-url",
  );
}

function MetaLine({
  name,
  seenAtMs,
}: {
  name: string;
  seenAtMs: number;
}) {
  const nowMs = useTickingNow();
  const label =
    seenAtMs <= 0 ? "たった今" : formatSeenAgo(seenAtMs, nowMs);

  return (
    <p className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">
      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
        {name}
      </span>
      <span aria-hidden> · </span>
      <span>{label}</span>
    </p>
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

function CopyReplyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async () => {
    if (!text.trim()) return;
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
      className="mt-2 inline-flex items-center gap-1 rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
      aria-label={copied ? "コピーしました" : "回答をコピー"}
    >
      {copied ? (
        <span className="text-xs text-zinc-500">コピーしました</span>
      ) : (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-4 w-4"
          aria-hidden
        >
          <path d="M7 3.5A1.5 1.5 0 0 1 8.5 2h3.879a1.5 1.5 0 0 1 1.06.44l3.122 3.12A1.5 1.5 0 0 1 17 6.622V12.5a1.5 1.5 0 0 1-1.5 1.5h-1v-3.379a3 3 0 0 0-.879-2.121L10.5 5.379A3 3 0 0 0 8.379 4.5H7v-1Z" />
          <path d="M4.5 6A1.5 1.5 0 0 0 3 7.5v9A1.5 1.5 0 0 0 4.5 18h7a1.5 1.5 0 0 0 1.5-1.5v-5.379a1.5 1.5 0 0 0-.44-1.06L9.44 6.439A1.5 1.5 0 0 0 8.378 6H4.5Z" />
        </svg>
      )}
    </button>
  );
}

function TodaySeparator() {
  return (
    <div
      className="mb-6 flex items-center gap-3"
      role="separator"
      aria-label="今日"
    >
      <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
      <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
        今日
      </span>
      <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
    </div>
  );
}

export function MessageList({
  messages,
  showTyping,
  messageSeenAt,
}: Props) {
  /** `useChat` が先に空の assistant を積む間、`showTyping` 用の TypingDots と二重表示になるのを防ぐ */
  const listMessages = showTyping
    ? messages.filter((m) => {
        if (m.role !== "assistant") {
          return true;
        }
        const body = textFromMessage(m);
        const sources = sourceUrlPartsFromMessage(m);
        return body.trim() !== "" || sources.length > 0;
      })
    : messages;

  return (
    <div className="flex flex-col gap-6">
      {messages.length > 0 ? <TodaySeparator /> : null}
      {listMessages.map((m) => {
        const seenAt = messageSeenAt.get(m.id) ?? 0;
        if (m.role === "user") {
          return (
            <div key={m.id} className="flex flex-col items-end gap-0">
              <MetaLine name={USER_DISPLAY_NAME} seenAtMs={seenAt} />
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-100 px-4 py-2.5 text-sm text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
                <p className="whitespace-pre-wrap leading-relaxed">
                  {textFromMessage(m)}
                </p>
              </div>
            </div>
          );
        }
        const body = textFromMessage(m);
        const sources = sourceUrlPartsFromMessage(m);
        return (
          <div key={m.id} className="flex flex-col items-start gap-0">
            <MetaLine name={ASSISTANT_DISPLAY_NAME} seenAtMs={seenAt} />
            <div className="max-w-[90%] rounded-2xl rounded-tl-md bg-zinc-50 px-4 py-3 text-sm text-zinc-900 dark:bg-zinc-800/50 dark:text-zinc-100">
              <MessageMarkdown text={body} />
              <SourceList sources={sources} />
            </div>
            {body.trim() ? <CopyReplyButton text={body} /> : null}
          </div>
        );
      })}
      {showTyping ? (
        <div className="flex flex-col items-start gap-0">
          <p className="mb-1 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">
              {ASSISTANT_DISPLAY_NAME}
            </span>
            <span aria-hidden> · </span>
            <span>たった今</span>
          </p>
          <div className="max-w-[90%] rounded-2xl rounded-tl-md bg-zinc-50 px-4 py-3 dark:bg-zinc-800/50">
            <TypingDots />
          </div>
        </div>
      ) : null}
    </div>
  );
}
