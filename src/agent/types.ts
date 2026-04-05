import "server-only";

import type { ResponseInput } from "openai/resources/responses/responses";

import type { NormalizedSearchHit } from "@/vertex-ai/types";
import type { SearchVarianceFlags } from "@/shared/types/search-variance";

export type ChatHistoryRole = "user" | "assistant";

export type AgentInput = {
  userMessage: string;
  history?: { role: string; content: string }[];
  signal?: AbortSignal;
  onTextDelta?: (delta: string) => void;
  /** 有効にするツール名リスト。未指定時は全ツールを使用。 */
  enabledTools?: string[];
  /**
   * mistore_events / shinjuku_brand の検索揺れ対応。キー省略は ON とみなす。
   */
  searchVariance?: Partial<SearchVarianceFlags>;
  /** トレースイベントのコールバック（サーバ側から呼ばれる）。 */
  onTrace?: (event: import("@/shared/types/trace").TraceEvent) => void;
};

export type AgentResult = {
  text: string;
  sources: NormalizedSearchHit[];
};

export function sanitizeHistory(
  history: { role: string; content: string }[] | undefined,
): { role: ChatHistoryRole; content: string }[] {
  if (!history?.length) {
    return [];
  }
  const out: { role: ChatHistoryRole; content: string }[] = [];
  for (const item of history) {
    if (item.role !== "user" && item.role !== "assistant") {
      continue;
    }
    if (typeof item.content !== "string") {
      continue;
    }
    const content = item.content.trim();
    if (!content) {
      continue;
    }
    out.push({ role: item.role, content });
  }
  return out;
}

/**
 * 最新ユーザー発話は `userMessage` を正とし、Responses API 向け入力配列を組み立てる。
 */
export function buildModelInput(
  userMessage: string,
  history: { role: string; content: string }[] | undefined,
  maxHistoryMessages: number,
): ResponseInput {
  const sanitized = sanitizeHistory(history);
  const canonical = userMessage.trim();

  let items: { role: ChatHistoryRole; content: string }[];
  if (sanitized.length === 0) {
    items = [{ role: "user", content: canonical }];
  } else {
    const last = sanitized[sanitized.length - 1];
    if (last.role === "user") {
      items = [
        ...sanitized.slice(0, -1),
        { role: "user", content: canonical },
      ];
    } else {
      items = [...sanitized, { role: "user", content: canonical }];
    }
  }

  return items.length > maxHistoryMessages
    ? items.slice(-maxHistoryMessages)
    : items;
}
