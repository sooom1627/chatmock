import "server-only";

import { getAccessToken } from "./auth";
import type { NormalizedSearchHit } from "./types";

export type VertexSearchParams = {
  query: string;
  topK?: number;
};

/** Console の serving config ID。異なる場合はここまたは将来の env で差し替え（SDK 例では `default_serving_config` もあり）。 */
const DEFAULT_SERVING_CONFIG_ID = "default_search";

const DEFAULT_COLLECTION = "default_collection";

/** リクエスト未指定時の取得件数 */
const DEFAULT_TOP_K = 10;

/**
 * 基本インデックス（Web サイト）向け API の pageSize 上限付近。それ以上は coerced されるためここで抑える。
 * @see Discovery Engine SearchRequest.pageSize の説明
 */
const MAX_PAGE_SIZE = 25;

/** スニペットの最大文字数（HTML 除去後）。長大レスポンスのノイズを LLM に渡さない。 */
const MAX_SNIPPET_CHARS = 600;

const API_ROOT = "https://discoveryengine.googleapis.com/v1";

/**
 * タイトルに含まれる他店舗固有キーワード。
 * cp.mistore.jp のような共通ドメインのページは URL で判別できないため、タイトルで除外する。
 */
const OTHER_STORE_KEYWORDS = [
  "日本橋三越",
  "銀座三越",
  "札幌三越",
  "仙台三越",
  "名古屋三越",
  "広島三越",
  "福岡三越",
  "高松三越",
  "松山三越",
  "岩田屋三越",
  "浦和伊勢丹",
  "立川伊勢丹",
  "京都伊勢丹",
  "丸井今井",
];

/**
 * 検索ヒットが伊勢丹新宿店に関連するかを判定する。
 * - タイトルに他店舗キーワードが含まれる場合 → 除外（false）
 * - それ以外（新宿店固有、またはグループ共通ページ）→ 通過（true）
 */
function isShinjukuRelevant(hit: NormalizedSearchHit): boolean {
  const title = hit.title;
  if (OTHER_STORE_KEYWORDS.some((kw) => title.includes(kw))) return false;
  return true;
}

/**
 * Vertex AI Search（Discovery Engine）を REST で呼び、正規化された結果を返す。
 *
 * - 認証は {@link getAccessToken}（AGENTS.md の Vertex 層と整合）。
 * - 0 件は空配列（例外にしない）。HTTP/API 失敗は throw（上位でユーザー向けメッセージに変換）。
 * - 生 HTML はスニペットから除去し、件数・文字数を切り詰める（AGENTS.md「正規化済みのみ LLM へ」）。
 * - 他店舗の結果はタイトルベースのフィルタで除外する（isShinjukuRelevant）。
 *
 * serving リソースは **engines** パス（`VERTEX_ENGINE_ID` = エンジン ID）。
 * dataStores のみの場合はリソース名が `.../dataStores/.../servingConfigs/...` となるため、別途パス組み立てが必要。
 */
export async function searchSupportDocs(
  params: VertexSearchParams,
): Promise<NormalizedSearchHit[]> {
  const project = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim();
  const engineId = process.env.VERTEX_ENGINE_ID?.trim();

  if (!project) {
    throw new Error("GOOGLE_CLOUD_PROJECT is not set");
  }
  if (!location) {
    throw new Error("GOOGLE_CLOUD_LOCATION is not set");
  }
  if (!engineId) {
    throw new Error("VERTEX_ENGINE_ID is not set");
  }

  const effectiveTopK = clampTopK(params.topK);
  // フィルタで結果が減ることを補うため、Discovery Engine からは多めに取得する
  const pageSize = Math.min(effectiveTopK * 2, MAX_PAGE_SIZE);

  const servingConfig =
    `projects/${project}/locations/${location}/collections/${DEFAULT_COLLECTION}` +
    `/engines/${engineId}/servingConfigs/${DEFAULT_SERVING_CONFIG_ID}`;

  const url = `${API_ROOT}/${servingConfig}:search`;
  const token = await getAccessToken();

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: params.query,
      pageSize,
      queryExpansionSpec: { condition: "AUTO" },
      spellCorrectionSpec: { mode: "AUTO" },
    }),
  });

  const rawText = await res.text();
  let body: unknown;
  try {
    body = rawText ? JSON.parse(rawText) : {};
  } catch {
    throw new Error(
      `Discovery Engine search returned non-JSON (status ${res.status}): ${rawText.slice(0, 200)}`,
    );
  }

  if (!res.ok) {
    const msg = formatApiError(body, res.status);
    throw new Error(msg);
  }

  const results = extractResults(body);
  const hits: NormalizedSearchHit[] = [];

  for (const item of results) {
    const hit = mapSearchResult(item);
    if (hit) hits.push(hit);
  }

  // 他店舗の結果を除外してから topK に切り詰める
  const filtered = hits.filter(isShinjukuRelevant);
  return filtered.slice(0, effectiveTopK);
}

function clampTopK(topK: number | undefined): number {
  if (topK === undefined || Number.isNaN(topK)) {
    return DEFAULT_TOP_K;
  }
  const n = Math.floor(topK);
  if (n < 1) return 1;
  return Math.min(n, MAX_PAGE_SIZE);
}

function formatApiError(body: unknown, status: number): string {
  if (body && typeof body === "object" && "error" in body) {
    const err = (body as { error?: { message?: string; status?: string } })
      .error;
    const parts = [`Discovery Engine search failed (${status})`];
    if (err?.message) parts.push(err.message);
    if (err?.status) parts.push(`[${err.status}]`);
    return parts.join(" ");
  }
  return `Discovery Engine search failed with HTTP ${status}`;
}

function extractResults(body: unknown): unknown[] {
  if (!body || typeof body !== "object") return [];
  const r = (body as { results?: unknown }).results;
  return Array.isArray(r) ? r : [];
}

function mapSearchResult(item: unknown): NormalizedSearchHit | null {
  if (!item || typeof item !== "object") return null;
  const o = item as Record<string, unknown>;

  const document = o.document as Record<string, unknown> | undefined;
  const chunk = o.chunk as Record<string, unknown> | undefined;
  const rankSignals = o.rankSignals as Record<string, unknown> | undefined;

  const title = pickTitle(document, chunk) ?? "(untitled)";
  const url = pickUrl(document, chunk) ?? "";
  let snippet = pickSnippet(document, chunk) ?? "";
  snippet = stripHtmlTags(snippet);
  snippet = truncateUtf16(snippet, MAX_SNIPPET_CHARS);

  const score = pickScore(rankSignals, chunk);

  if (!url && !snippet && title === "(untitled)") {
    return null;
  }

  const hit: NormalizedSearchHit = {
    title,
    url,
    snippet,
  };
  if (score !== undefined) hit.score = score;
  return hit;
}

function pickTitle(
  document: Record<string, unknown> | undefined,
  chunk: Record<string, unknown> | undefined,
): string | undefined {
  const fromDoc =
    readStructString(document?.derivedStructData, [
      "title",
      "displayTitle",
      "name",
    ]) ??
    readStructString(document?.structData, ["title", "displayTitle", "name"]);
  if (fromDoc) return fromDoc;

  const fromChunk =
    readStructString(chunk?.derivedStructData, ["title"]) ??
    readStructString(chunk?.documentMetadata as Record<string, unknown>, [
      "title",
    ]);
  if (fromChunk) return fromChunk;

  const name = document?.name;
  if (typeof name === "string" && name) {
    const seg = name.split("/").pop();
    if (seg) return seg;
  }
  return undefined;
}

function pickUrl(
  document: Record<string, unknown> | undefined,
  chunk: Record<string, unknown> | undefined,
): string | undefined {
  const content = document?.content as Record<string, unknown> | undefined;
  const uri = content?.uri;
  if (typeof uri === "string" && uri) return uri;

  const fromDoc =
    readStructString(document?.derivedStructData, ["link", "url", "uri"]) ??
    readStructString(document?.structData, ["link", "url", "uri"]);
  if (fromDoc) return fromDoc;

  const urls = chunk?.dataUrls;
  if (Array.isArray(urls) && urls.length > 0 && typeof urls[0] === "string") {
    return urls[0];
  }

  return undefined;
}

function pickSnippet(
  document: Record<string, unknown> | undefined,
  chunk: Record<string, unknown> | undefined,
): string | undefined {
  const fromDoc =
    readSnippetsFromStruct(document?.derivedStructData) ??
    readSnippetsFromStruct(document?.structData);
  if (fromDoc) return fromDoc;

  const chunkContent = chunk?.content;
  if (typeof chunkContent === "string" && chunkContent.trim()) {
    return chunkContent.trim();
  }

  return readSnippetsFromStruct(chunk?.derivedStructData);
}

function pickScore(
  rankSignals: Record<string, unknown> | undefined,
  chunk: Record<string, unknown> | undefined,
): number | undefined {
  const rs = rankSignals?.relevanceScore;
  if (typeof rs === "number" && !Number.isNaN(rs)) return rs;

  const cr = chunk?.relevanceScore;
  if (typeof cr === "number" && !Number.isNaN(cr)) return cr;

  return undefined;
}

/** protobuf Struct の JSON（fields + *Value）とプレーンオブジェクトの両方から文字列を読む */
function readStructString(
  struct: unknown,
  keys: string[],
): string | undefined {
  if (!struct || typeof struct !== "object") return undefined;
  const o = struct as Record<string, unknown>;

  for (const key of keys) {
    const v = o[key];
    if (typeof v === "string" && v.trim()) return v.trim();
    const fromWrapped = unwrapProtoValue(v);
    if (typeof fromWrapped === "string" && fromWrapped.trim()) {
      return fromWrapped.trim();
    }
  }

  const fields = o.fields as Record<string, unknown> | undefined;
  if (fields && typeof fields === "object") {
    for (const key of keys) {
      const fromWrapped = unwrapProtoValue(fields[key]);
      if (typeof fromWrapped === "string" && fromWrapped.trim()) {
        return fromWrapped.trim();
      }
    }
  }

  return undefined;
}

function readSnippetsFromStruct(struct: unknown): string | undefined {
  if (!struct || typeof struct !== "object") return undefined;
  const o = struct as Record<string, unknown>;

  const tryKeys = ["snippets", "snippet", "description", "summary"];
  for (const key of tryKeys) {
    const v = o[key];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (Array.isArray(v)) {
      const joined = v
        .map((x) => {
          if (typeof x === "string") return x;
          if (x && typeof x === "object") {
            const s = (x as Record<string, unknown>).snippet;
            if (typeof s === "string") return s;
            const t = (x as Record<string, unknown>).text;
            if (typeof t === "string") return t;
          }
          return "";
        })
        .filter(Boolean)
        .join(" ");
      if (joined.trim()) return joined.trim();
    }
    const unwrapped = unwrapProtoValue(v);
    if (typeof unwrapped === "string" && unwrapped.trim()) return unwrapped.trim();
  }

  const fields = o.fields as Record<string, unknown> | undefined;
  if (fields && typeof fields === "object") {
    for (const key of tryKeys) {
      const unwrapped = unwrapProtoValue(fields[key]);
      if (typeof unwrapped === "string" && unwrapped.trim()) {
        return unwrapped.trim();
      }
      if (Array.isArray(unwrapped)) {
        const joined = unwrapped
          .filter((x): x is string => typeof x === "string")
          .join(" ");
        if (joined.trim()) return joined.trim();
      }
    }
  }

  return undefined;
}

function unwrapProtoValue(v: unknown): string | string[] | undefined {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "string") return v;
  if (typeof v !== "object") return undefined;
  const w = v as Record<string, unknown>;
  if (typeof w.stringValue === "string") return w.stringValue;
  if (typeof w.numberValue === "number") return String(w.numberValue);
  if (w.listValue && typeof w.listValue === "object") {
    const values = (w.listValue as { values?: unknown[] }).values;
    if (!Array.isArray(values)) return undefined;
    const out: string[] = [];
    for (const item of values) {
      const s = unwrapProtoValue(item);
      if (typeof s === "string") out.push(s);
      else if (Array.isArray(s)) out.push(...s);
    }
    return out.length ? out.join(" ") : undefined;
  }
  return undefined;
}

/**
 * スニペットから HTML タグを除去（完全なサニタイズではない。LLM への生 HTML 渡しを避けるための軽量処理）。
 */
function stripHtmlTags(s: string): string {
  return s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function truncateUtf16(s: string, maxChars: number): string {
  if (s.length <= maxChars) return s;
  return s.slice(0, maxChars).trimEnd() + "…";
}
