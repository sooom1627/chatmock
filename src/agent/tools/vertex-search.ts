import "server-only";

import { searchSupportDocs } from "@/vertex-ai/search";
import type { NormalizedSearchHit } from "@/vertex-ai/types";
import type { ToolHandler } from "./registry";

/**
 * 1 回の vertex_search でチャット「参照」欄へマージする件数上限。
 * LLM へのツール出力は {@link searchSupportDocs} の全ヒットのままとし、UI 用ソースだけ絞る。
 */
const MAX_REFERENCE_HITS_PER_VERTEX_CALL = 3;

function hitsForReferenceStrip(hits: NormalizedSearchHit[]): NormalizedSearchHit[] {
  if (hits.length === 0) return hits;
  const ordered = hitsSomeScore(hits) ? sortByScoreDesc(hits) : hits;
  return ordered.slice(0, MAX_REFERENCE_HITS_PER_VERTEX_CALL);
}

function hitsSomeScore(hits: NormalizedSearchHit[]): boolean {
  return hits.some(
    (h) => typeof h.score === "number" && !Number.isNaN(h.score),
  );
}

function sortByScoreDesc(hits: NormalizedSearchHit[]): NormalizedSearchHit[] {
  return [...hits].sort((a, b) => {
    const sa =
      typeof a.score === "number" && !Number.isNaN(a.score)
        ? a.score
        : Number.NEGATIVE_INFINITY;
    const sb =
      typeof b.score === "number" && !Number.isNaN(b.score)
        ? b.score
        : Number.NEGATIVE_INFINITY;
    return sb - sa;
  });
}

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
    mergeSearchHitsInto(
      context.collectedSources,
      hitsForReferenceStrip(hits),
    );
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
