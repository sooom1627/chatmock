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

/** モデル向け: 巨大な brandId・ecGroupName・floorGuideUrl（sources に同梱）は出さない */
function locationsForModelOutput(
  locations: ShinjukuBrandLocation[],
): Record<string, string | undefined>[] {
  return locations.map((loc) => {
    const row: Record<string, string | undefined> = {
      brandName: loc.brandName,
      category: loc.category,
      floor: loc.floor,
      okaiba: loc.okaiba,
      floorGuideTitle: loc.floorGuideTitle,
    };
    const en = loc.brandNameEn.trim();
    const kana = loc.brandNameKana.trim();
    if (en) row.brandNameEn = en;
    if (kana) row.brandNameKana = kana;
    const tel = loc.tel?.trim();
    if (tel) row.tel = tel;
    return row;
  });
}

const QUERIES_MAX = 16;

/**
 * `shinjuku_brand` ツールの実行ハンドラ（新宿店 店頭ブランド CSV）。
 */
export const shinjukuBrandHandler: ToolHandler = async (call, context) => {
  let queries: string[];
  try {
    const parsed = JSON.parse(call.arguments) as {
      queries?: unknown;
      /** @deprecated 旧スキーマ */
      query?: unknown;
    };
    if (Array.isArray(parsed.queries)) {
      queries = parsed.queries
        .filter((x): x is string => typeof x === "string")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, QUERIES_MAX);
    } else if (typeof parsed.query === "string" && parsed.query.trim()) {
      queries = [parsed.query.trim()];
    } else {
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "invalid_arguments",
          message: "queries must be a non-empty array of strings (OR match).",
        }),
      };
    }
    if (queries.length === 0) {
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "invalid_arguments",
          message: "queries must contain at least one non-empty string.",
        }),
      };
    }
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
    const { locations, truncated } = searchShinjukuBrands(queries, {
      queryVariance: context.searchVariance.shinjukuBrand,
    });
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
      output: JSON.stringify({
        locations: locationsForModelOutput(locations),
        ...(truncated ? { truncated: true } : {}),
      }),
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
