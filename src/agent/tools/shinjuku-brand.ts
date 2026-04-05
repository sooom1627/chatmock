import "server-only";

import type { NormalizedSearchHit } from "@/vertex-ai/types";

import { searchShinjukuBrands } from "@/features/shinjuku-brand/server";
import type { ShinjukuBrandLocation } from "@/features/shinjuku-brand/types";

import type { ToolHandler } from "./registry";

function floorGuideReferenceHit(loc: ShinjukuBrandLocation): NormalizedSearchHit {
  return {
    title: `伊勢丹新宿店｜${loc.floorGuideTitle}`,
    url: loc.floorGuideUrl,
    snippet: `${loc.brandName}（${loc.okaiba}・${loc.category}）の売場があるフロアの公式案内です。`,
  };
}

function mergeReferenceHit(collected: NormalizedSearchHit[], hit: NormalizedSearchHit): void {
  const url = typeof hit.url === "string" ? hit.url.trim() : "";
  if (!url || collected.some((h) => h.url === url)) {
    return;
  }
  collected.push(hit);
}

/**
 * `shinjuku_brand` ツールの実行ハンドラ（新宿店 店頭ブランド CSV）。
 */
export const shinjukuBrandHandler: ToolHandler = async (call, context) => {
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
    const { locations, truncated } = searchShinjukuBrands(query);
    if (locations.length > 0) {
      const seenRef = new Set(
        context.collectedSources.map((h) => (typeof h.url === "string" ? h.url.trim() : "")),
      );
      for (const loc of locations) {
        const u = loc.floorGuideUrl.trim();
        if (!u || seenRef.has(u)) {
          continue;
        }
        seenRef.add(u);
        mergeReferenceHit(context.collectedSources, floorGuideReferenceHit(loc));
      }
    }
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({ locations, ...(truncated ? { truncated: true } : {}) }),
    };
  } catch (e) {
    console.error("[tools/shinjuku-brand] load or search failed", e);
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "brand_data_failed",
        message: "Brand data could not be loaded.",
      }),
    };
  }
};
