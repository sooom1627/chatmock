import "server-only";

import { searchSupportDocs } from "@/vertex-ai/search";
import type { NormalizedSearchHit } from "@/vertex-ai/types";
import type { ToolHandler } from "./registry";

function mergeSearchHitsInto(
  collected: NormalizedSearchHit[],
  hits: NormalizedSearchHit[],
): void {
  const seen = new Set(collected.map((h) => h.url));
  for (const hit of hits) {
    const url = typeof hit.url === "string" ? hit.url.trim() : "";
    if (!url || seen.has(url)) {
      continue;
    }
    seen.add(url);
    collected.push(hit);
  }
}

/**
 * `vertex_search` ツールの実行ハンドラ。
 * 引数パース・Vertex AI Search 呼び出し・結果正規化・エラー変換を担う。
 */
export const vertexSearchHandler: ToolHandler = async (call, context) => {
  let query: string;
  try {
    const parsed = JSON.parse(call.arguments) as { query?: unknown };
    if (typeof parsed.query !== "string" || !parsed.query.trim()) {
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "invalid_arguments",
          message: "Missing or invalid query.",
        }),
      };
    }
    query = parsed.query.trim();
  } catch {
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "invalid_arguments",
        message: "Could not parse tool arguments.",
      }),
    };
  }

  try {
    const hits = await searchSupportDocs({ query });
    mergeSearchHitsInto(context.collectedSources, hits);
    if (process.env.NODE_ENV === "development") {
      console.log("[tools/vertex-search] hits", { query, hitCount: hits.length, hits });
    }
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({ hits }),
    };
  } catch (e) {
    console.error("[tools/vertex-search] Vertex search failed", e);
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "search_failed",
        message: "Search could not be completed.",
      }),
    };
  }
};
