import "server-only";

import {
  searchMistoreEvents,
} from "@/features/mistore-events/server";

import type { ToolHandler } from "./registry";

export type { NormalizedMistoreEvent } from "@/features/mistore-events/types";

/**
 * `mistore_events` ツールの実行ハンドラ。
 */
export const mistoreEventsHandler: ToolHandler = async (call, context) => {
  void context;
  try {
    const parsed = JSON.parse(call.arguments) as { query?: unknown };
    const rawQuery = parsed.query;
    if (typeof rawQuery !== "string") {
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "invalid_arguments",
          message: "query must be a string (use empty string for all current events).",
        }),
      };
    }
    const query = rawQuery.trim() ? rawQuery.trim() : undefined;

    const { events, truncated } = await searchMistoreEvents({
      ...(query ? { query } : {}),
    });
    // 開催中イベントをすべて参照欄に載せると無関係 URL が並ぶため、collectedSources にはマージしない。
    // ツール出力の events はモデルが回答に利用する。公式 URL が必要なら vertex_search で補う。
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({ events, ...(truncated ? { truncated: true } : {}) }),
    };
  } catch (e) {
    console.error("[tools/mistore-events] fetch failed", e);
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({ error: "fetch_failed" }),
    };
  }
};
