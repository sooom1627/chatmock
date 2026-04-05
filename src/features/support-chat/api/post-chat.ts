import type { ChatMessage } from "../types/chat-message";

export type PostChatPayload = {
  message: string;
  /** 直近ターン（サーバで `run-agent` に引き渡し）。省略時は当ターンのみ */
  history?: Pick<ChatMessage, "role" | "content">[];
};

export type PostChatResponse = {
  reply: string;
};

const logChatTraffic =
  process.env.NODE_ENV === "development"
    ? (label: string, data: unknown) => {
        console.log(`[postChat] ${label}`, data);
      }
    : () => {};

/**
 * POST /api/chat。ストリーミング化する場合は別関数に切り出す。
 */
export async function postChat(
  payload: PostChatPayload,
): Promise<PostChatResponse> {
  logChatTraffic("→ POST /api/chat body", payload);

  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const raw = await res.text();
  logChatTraffic("← HTTP status", res.status);

  if (!res.ok) {
    logChatTraffic("← error body", raw);
    throw new Error(`Chat request failed: ${res.status}`);
  }

  let data: PostChatResponse;
  try {
    data = JSON.parse(raw) as PostChatResponse;
  } catch {
    logChatTraffic("← invalid JSON", raw);
    throw new Error("Chat response was not valid JSON");
  }

  logChatTraffic("← JSON body", data);
  return data;
}
