"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { UIMessage } from "ai";
import type { TraceEvent } from "@/shared/types/trace";

type TracePart = {
  type: string;
  id?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
};

function extractTraceEvents(messages: UIMessage[]): TraceEvent[] {
  const events: TraceEvent[] = [];
  for (const msg of messages) {
    if (msg.role !== "assistant") continue;
    for (const part of msg.parts) {
      if ((part as TracePart).type === "data-trace") {
        const event = (part as TracePart).data as TraceEvent;
        if (event && typeof event.type === "string") {
          events.push(event);
        }
      }
    }
  }
  return events;
}

type EventConfig = {
  label: string;
  badge: string;
};

function getEventConfig(type: TraceEvent["type"]): EventConfig {
  switch (type) {
    case "loop_start":
      return {
        label: "loop_start",
        badge: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
      };
    case "model_call":
      return {
        label: "model_call",
        badge:
          "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
      };
    case "tool_call":
      return {
        label: "tool_call",
        badge:
          "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
      };
    case "tool_result":
      return {
        label: "tool_result",
        badge:
          "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
      };
    case "loop_end":
      return {
        label: "loop_end",
        badge: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
      };
    case "loop_error":
      return {
        label: "loop_error",
        badge: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
      };
    case "guardrail_check":
      return {
        label: "guardrail",
        badge:
          "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
      };
    default:
      return {
        label: type,
        badge: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
      };
  }
}

function isExpandable(event: TraceEvent): boolean {
  return event.type === "tool_call" || event.type === "tool_result";
}

function getExpandContent(event: TraceEvent): { raw: string; fullLength?: number } | null {
  if (event.type === "tool_call") {
    return { raw: event.args };
  }
  if (event.type === "tool_result" && event.rawOutput != null) {
    return {
      raw: event.rawOutput,
      fullLength: event.truncated ? undefined : undefined,
    };
  }
  return null;
}

function formatJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      void navigator.clipboard.writeText(text).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    },
    [text],
  );

  return (
    <button
      onClick={handleCopy}
      className="ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 transition-colors hover:bg-zinc-200 hover:text-zinc-600 dark:text-zinc-500 dark:hover:bg-zinc-700 dark:hover:text-zinc-300"
      title="コピー"
    >
      {copied ? "✓ コピー済み" : "コピー"}
    </button>
  );
}

function DetailPanel({
  event,
  totalOriginalLength,
}: {
  event: TraceEvent;
  totalOriginalLength?: number;
}) {
  const content = getExpandContent(event);
  if (!content) return null;

  const formatted = formatJson(content.raw);
  const isTruncated =
    event.type === "tool_result" && event.truncated === true;
  const omittedChars =
    isTruncated && totalOriginalLength != null
      ? totalOriginalLength - content.raw.length
      : null;

  return (
    <div
      className="mt-1 overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-700"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1 border-b border-zinc-200 bg-zinc-100 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-800">
        <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
          {event.type === "tool_call" ? "args" : "output"}
        </span>
        <CopyButton text={content.raw} />
      </div>
      <pre className="max-h-48 overflow-auto bg-white p-2 text-[10px] leading-relaxed text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
        {formatted}
      </pre>
      {isTruncated && (
        <div className="border-t border-zinc-200 bg-zinc-50 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-800/60">
          <span className="text-[10px] text-amber-600 dark:text-amber-400">
            {omittedChars != null
              ? `… 以降 ${omittedChars} 文字省略（表示上限 2000 文字）`
              : "… 2000 文字で切り詰め済み"}
          </span>
        </div>
      )}
    </div>
  );
}

function EventDetail({ event }: { event: TraceEvent }) {
  switch (event.type) {
    case "loop_start":
      return (
        <span className="text-zinc-400">
          history:{event.historyLength} input:{event.inputLength}
        </span>
      );
    case "model_call":
      return <span className="text-zinc-400">round {event.round}</span>;
    case "tool_call": {
      let args = "";
      try {
        const parsed = JSON.parse(event.args) as Record<string, unknown>;
        const first = Object.values(parsed)[0];
        args =
          typeof first === "string"
            ? first.length > 40
              ? first.slice(0, 40) + "…"
              : first
            : event.args.slice(0, 40);
      } catch {
        args = event.args.slice(0, 40);
      }
      return (
        <span>
          <span className="font-medium text-zinc-700 dark:text-zinc-200">
            {event.toolName}
          </span>
          {args ? (
            <span className="ml-1 text-zinc-400">({args})</span>
          ) : null}
        </span>
      );
    }
    case "tool_result": {
      const hasError = !!event.error;
      return (
        <span>
          <span className="font-medium text-zinc-700 dark:text-zinc-200">
            {event.toolName}
          </span>
          {hasError ? (
            <span className="ml-1 text-red-500">{event.error}</span>
          ) : event.hitCount != null ? (
            <span className="ml-1 text-zinc-400">
              {event.hitCount} hits · {event.durationMs}ms
            </span>
          ) : (
            <span className="ml-1 text-zinc-400">{event.durationMs}ms</span>
          )}
        </span>
      );
    }
    case "loop_end":
      return (
        <span className="text-zinc-400">
          rounds:{event.rounds} chars:{event.textLength}
        </span>
      );
    case "loop_error":
      return (
        <span className="text-red-500">
          r:{event.round} {event.error}
        </span>
      );
    case "guardrail_check":
      return (
        <span>
          <span className="font-medium text-zinc-700 dark:text-zinc-200">
            {event.name}
          </span>
          <span
            className={[
              "ml-1",
              event.pass ? "text-emerald-500" : "text-red-500",
            ].join(" ")}
          >
            {event.pass ? "pass" : "fail"}
          </span>
          {event.reason ? (
            <span className="ml-1 text-zinc-400">{event.reason}</span>
          ) : null}
        </span>
      );
    default:
      return null;
  }
}

type Props = {
  messages: UIMessage[];
};

export function TraceLog({ messages }: Props) {
  const events = extractTraceEvents(messages);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events.length]);

  const handleRowClick = useCallback(
    (i: number) => {
      setExpandedIdx((prev) => (prev === i ? null : i));
    },
    [],
  );

  return (
    <aside className="flex h-full flex-col overflow-hidden border-l border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/50">
      <header className="flex shrink-0 items-center gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-400 dark:bg-sky-500"
          aria-hidden
        />
        <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Trace Log
        </h2>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {events.length === 0 ? (
          <p className="mt-4 text-center text-xs text-zinc-400 dark:text-zinc-600">
            メッセージを送信するとログが表示されます
          </p>
        ) : (
          <ol className="flex flex-col gap-1">
            {events.map((event, i) => {
              const cfg = getEventConfig(event.type);
              const expandable = isExpandable(event);
              const isExpanded = expandedIdx === i;

              return (
                <li key={i} className="flex flex-col">
                  <div
                    className={[
                      "flex items-start gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800/50",
                      expandable
                        ? "cursor-pointer select-none"
                        : "",
                    ].join(" ")}
                    onClick={expandable ? () => handleRowClick(i) : undefined}
                  >
                    <span
                      className={[
                        "mt-px shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                        cfg.badge,
                      ].join(" ")}
                    >
                      {cfg.label}
                    </span>
                    <span className="min-w-0 flex-1 wrap-break-word leading-relaxed text-zinc-600 dark:text-zinc-300">
                      <EventDetail event={event} />
                    </span>
                    {expandable && (
                      <span className="mt-px shrink-0 text-[10px] text-zinc-400 dark:text-zinc-500">
                        {isExpanded ? "▾" : "▸"}
                      </span>
                    )}
                  </div>
                  {isExpanded && expandable && (
                    <div className="px-2 pb-1">
                      <DetailPanel event={event} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        <div ref={bottomRef} />
      </div>

      {events.length > 0 && (
        <div className="shrink-0 border-t border-zinc-200 px-4 py-2 dark:border-zinc-800">
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
            {events.length} events
          </p>
        </div>
      )}
    </aside>
  );
}
