import type { ChatMessage } from "../types/chat-message";

export type PostChatPayload = {
  message: string;
  /** M4 以降: 直近ターンを載せる */
  history?: Pick<ChatMessage, "role" | "content">[];
};

export type PostChatResponse = {
  reply: string;
};

/**
 * POST /api/chat。ストリーミング化する場合は別関数に切り出す。
 */
export async function postChat(
  payload: PostChatPayload,
): Promise<PostChatResponse> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Chat request failed: ${res.status}`);
  }

  return (await res.json()) as PostChatResponse;
}
