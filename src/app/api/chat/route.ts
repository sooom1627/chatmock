import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
} from "ai";
import type { UIMessage } from "ai";

import { runAgent } from "@/agent";
import type { SearchVarianceFlags } from "@/shared/types/search-variance";
import type { TraceEvent } from "@/shared/types/trace";

import { isUIMessageLike, uiMessagesToAgentInput } from "./parse-ui-messages";

export const runtime = "nodejs";

const DEFAULT_CLIENT_TIMEOUT_MS = 120_000;
const SERVER_TIMEOUT_BUFFER_MS = 10_000;

const USER_FACING_AGENT_ERROR =
  "応答を取得できませんでした。しばらくしてからもう一度お試しください。";
const USER_FACING_TIMEOUT =
  "一定時間内に応答が完了しませんでした。時間をおいて再度お試しください。";

function parseTimeoutMs(envKey: string, fallback: number): number {
  const raw = process.env[envKey];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) {
    return fallback;
  }
  return n;
}

function mergeRequestAndTimeout(
  request: Request,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onReqAbort = () => controller.abort();
  request.signal.addEventListener("abort", onReqAbort);
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      request.signal.removeEventListener("abort", onReqAbort);
    },
  };
}

function isAbortError(e: unknown): boolean {
  return (
    e instanceof DOMException && e.name === "AbortError"
  ) || (e instanceof Error && e.name === "AbortError");
}

function logChatBadRequest(requestId: string, reason: string): void {
  console.warn("[api/chat] bad request", { requestId, reason });
}

function parseSearchVarianceFromBody(
  body: unknown,
): Partial<SearchVarianceFlags> | undefined {
  const raw = (body as { searchVariance?: unknown }).searchVariance;
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }
  const o = raw as Record<string, unknown>;
  const out: Partial<SearchVarianceFlags> = {};
  if (typeof o.mistoreEvents === "boolean") {
    out.mistoreEvents = o.mistoreEvents;
  }
  if (typeof o.shinjukuBrand === "boolean") {
    out.shinjukuBrand = o.shinjukuBrand;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * チャット API。`useChat` 向け UI メッセージ SSE。`runAgent` は接合点。
 */
export async function POST(request: Request) {
  const requestId = generateId();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    logChatBadRequest(requestId, "invalid_json");
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const rawMessages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(rawMessages)) {
    logChatBadRequest(requestId, "messages_required");
    return new Response(JSON.stringify({ error: "messages is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const messages: UIMessage[] = [];
  for (const m of rawMessages) {
    if (!isUIMessageLike(m)) {
      logChatBadRequest(requestId, "invalid_message_shape");
      return new Response(JSON.stringify({ error: "invalid message shape" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    messages.push(m);
  }

  const parsed = uiMessagesToAgentInput(messages);
  if (!parsed) {
    logChatBadRequest(requestId, "no_valid_user_message");
    return new Response(
      JSON.stringify({ error: "no valid user message in history" }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  const rawEnabledTools = (body as { enabledTools?: unknown }).enabledTools;
  const enabledTools: string[] | undefined =
    Array.isArray(rawEnabledTools) &&
    rawEnabledTools.every((t) => typeof t === "string")
      ? (rawEnabledTools as string[])
      : undefined;

  const searchVariance = parseSearchVarianceFromBody(body);

  const clientMs = parseTimeoutMs(
    "CHAT_CLIENT_TIMEOUT_MS",
    DEFAULT_CLIENT_TIMEOUT_MS,
  );
  const serverMs = parseTimeoutMs(
    "CHAT_SERVER_TIMEOUT_MS",
    clientMs + SERVER_TIMEOUT_BUFFER_MS,
  );

  const { signal, cleanup } = mergeRequestAndTimeout(request, serverMs);

  const stream = createUIMessageStream({
    originalMessages: messages,
    execute: async ({ writer }) => {
      const textId = generateId();
      let textStarted = false;
      // SSE keepalive: ツール実行中にデータが流れず接続が切れるのを防ぐ
      const heartbeat = setInterval(() => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (writer as any).write({ type: "data-heartbeat" });
        } catch {
          /* stream already closed */
        }
      }, 10_000);

      try {
        writer.write({ type: "start" });
        writer.write({ type: "start-step" });

        const onTrace = (event: TraceEvent) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (writer as any).write({
            type: "data-trace",
            id: generateId(),
            data: event,
          });
        };

        const { text, sources } = await runAgent({
          userMessage: parsed.userMessage,
          history: parsed.history,
          signal,
          enabledTools,
          ...(searchVariance != null ? { searchVariance } : {}),
          onTrace,
          onTextDelta: (delta) => {
            if (!textStarted) {
              writer.write({ type: "text-start", id: textId });
              textStarted = true;
            }
            writer.write({ type: "text-delta", id: textId, delta });
          },
        });
        if (!textStarted && text) {
          writer.write({ type: "text-start", id: textId });
          writer.write({ type: "text-delta", id: textId, delta: text });
          textStarted = true;
        }
        if (textStarted) {
          writer.write({ type: "text-end", id: textId });
        }
        for (const src of sources) {
          const url = typeof src.url === "string" ? src.url.trim() : "";
          if (!url) {
            continue;
          }
          const title =
            typeof src.title === "string" && src.title.trim()
              ? src.title.trim()
              : undefined;
          writer.write({
            type: "source-url",
            sourceId: url,
            url,
            ...(title != null ? { title } : {}),
          });
        }
        writer.write({ type: "finish-step" });
        writer.write({ type: "finish", finishReason: "stop" });
      } catch (e) {
        if (isAbortError(e)) {
          console.error("[api/chat] aborted or timed out", e);
          writer.write({ type: "error", errorText: USER_FACING_TIMEOUT });
        } else {
          console.error("[api/chat]", e);
          writer.write({ type: "error", errorText: USER_FACING_AGENT_ERROR });
        }
      } finally {
        clearInterval(heartbeat);
        cleanup();
      }
    },
    onError: (err) => {
      console.error("[api/chat] stream onError", err);
      return USER_FACING_AGENT_ERROR;
    },
  });

  return createUIMessageStreamResponse({ stream });
}
