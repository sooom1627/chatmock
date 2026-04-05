import type { UIMessage } from "ai";

function textFromMessage(message: UIMessage): string {
  if (!Array.isArray(message.parts)) {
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

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

export function isUIMessageLike(v: unknown): v is UIMessage {
  if (!isRecord(v)) return false;
  if (typeof v.id !== "string") return false;
  if (v.role !== "user" && v.role !== "assistant" && v.role !== "system") {
    return false;
  }
  return Array.isArray(v.parts);
}

/**
 * `useChat` が送る `messages` から `runAgent` 用の最新ユーザー発話と履歴を取り出す。
 * 末尾から最後の user メッセージを正とし、それより前を履歴とする。
 */
export function uiMessagesToAgentInput(messages: UIMessage[]): {
  userMessage: string;
  history: { role: "user" | "assistant"; content: string }[];
} | null {
  let lastUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") {
      lastUserIndex = i;
      break;
    }
  }
  if (lastUserIndex < 0) {
    return null;
  }
  const userMessage = textFromMessage(messages[lastUserIndex]).trim();
  if (!userMessage) {
    return null;
  }

  const history: { role: "user" | "assistant"; content: string }[] = [];
  for (let i = 0; i < lastUserIndex; i++) {
    const m = messages[i];
    if (m.role !== "user" && m.role !== "assistant") {
      continue;
    }
    const content = textFromMessage(m).trim();
    if (!content) {
      continue;
    }
    history.push({ role: m.role, content });
  }

  return { userMessage, history };
}
