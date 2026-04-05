import "server-only";

import { searchMistoreEvents } from "@/features/mistore-events/server";

import type { ToolHandler } from "./registry";

export type { NormalizedMistoreEvent } from "@/features/mistore-events/types";

const QUERIES_MAX = 16;

/**
 * `mistore_events` ツールの実行ハンドラ。
 */
export const mistoreEventsHandler: ToolHandler = async (call, context) => {
  try {
    const parsed = JSON.parse(call.arguments) as {
      queries?: unknown;
      /** @deprecated 旧スキーマ */
      query?: unknown;
    };

    let searchOpts: Parameters<typeof searchMistoreEvents>[0];

    if (Array.isArray(parsed.queries)) {
      const queries = parsed.queries
        .filter((x): x is string => typeof x === "string")
        .slice(0, QUERIES_MAX);
      searchOpts = { queries };
    } else if (typeof parsed.query === "string") {
      searchOpts = { query: parsed.query };
    } else {
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "invalid_arguments",
          message:
            "queries must be an array of strings (use [] for all current events; multiple strings are OR-matched).",
        }),
      };
    }

    const { events, truncated } = await searchMistoreEvents({
      ...searchOpts,
      searchVariance: context.searchVariance,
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
