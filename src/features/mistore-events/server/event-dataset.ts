import "server-only";

import { searchShinjukuBrands } from "@/features/shinjuku-brand/server";
import type { SearchVarianceFlags } from "@/shared/types/search-variance";
import { normalizeSearchVariance } from "@/shared/types/search-variance";
import {
  normalizeForQueryMatch,
  normalizedQueryVariants,
} from "@/shared/text/query-match";

import type { NormalizedMistoreEvent } from "../types";

const EVENTS_URL =
  "https://www.mistore.jp/store/shinjuku/rss/site/events.json?ded=1";
const STORE_PAGE_BASE = "https://www.mistore.jp/store";

const FETCH_TIMEOUT_MS = 12_000;
const MAX_DESCRIPTION_CHARS = 600;
const MAX_EVENTS_PER_QUERY = 50;
const CACHE_TTL_MS = 60_000;
/** 店頭ブランド CSV から別表記を広げすぎないよう、ヒットを束ねる単位（brand_id 種類）の上限 */
const MAX_BRAND_IDS_FOR_MISTORE_EVENT_ALIAS_EXPAND = 12;

type RawFloorTag = { title?: unknown };
type RawEventRow = {
  schedule?: unknown;
  navTitle?: unknown;
  path?: unknown;
  dateFrom?: unknown;
  dateTo?: unknown;
  location?: unknown;
  comment?: unknown;
  floorTag?: unknown;
};

type PreparedMistoreEvent = {
  event: NormalizedMistoreEvent;
  normBlob: string;
};

let fetchCache: { expiresAt: number; prepared: PreparedMistoreEvent[] } | null =
  null;

function stripHtmlTags(s: string): string {
  return s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function truncateUtf16(s: string, maxChars: number): string {
  if (s.length <= maxChars) return s;
  return s.slice(0, maxChars).trimEnd() + "…";
}

/** brand・イベント共通のクエリ正規化（NFKC・小文字・trim）。後方互換名。 */
export const normalizeForMatch = normalizeForQueryMatch;

export function parseTokyoDateTime(s: unknown): Date | null {
  if (typeof s !== "string") return null;
  const trimmed = s.trim();
  if (!trimmed) return null;
  const m =
    /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?$/.exec(trimmed);
  if (!m) return null;
  const [, y, mo, d, hh = "00", mm = "00"] = m;
  return new Date(`${y}-${mo}-${d}T${hh}:${mm}:00+09:00`);
}

/**
 * 公式 JSON の1行が、指定時刻において開催中として扱うべきか（純粋関数）。
 */
export function isMistoreEventRowActiveAt(row: unknown, now: Date): boolean {
  if (!row || typeof row !== "object") return false;
  const r = row as RawEventRow;
  if (normalizeForMatch(String(r.schedule ?? "")) !== "on") {
    return false;
  }
  const from = parseTokyoDateTime(r.dateFrom);
  const to = parseTokyoDateTime(r.dateTo);
  if (from && now < from) return false;
  if (to && now > to) return false;
  return true;
}

function buildEventUrl(path: unknown): string | undefined {
  if (typeof path !== "string" || !path.trim()) return undefined;
  const p = path.trim();
  if (p.startsWith("http://") || p.startsWith("https://")) return p;
  const base = STORE_PAGE_BASE.replace(/\/$/, "");
  const seg = p.startsWith("/") ? p : `/${p}`;
  return `${base}${seg}`;
}

function floorFromRow(row: RawEventRow): string | undefined {
  const tags = row.floorTag;
  if (Array.isArray(tags)) {
    const titles = tags
      .map((t) => {
        const ft = t as RawFloorTag;
        return typeof ft.title === "string" ? ft.title.trim() : "";
      })
      .filter(Boolean);
    if (titles.length) return titles.join("、");
  }
  if (typeof row.location === "string" && row.location.trim()) {
    return row.location.trim();
  }
  return undefined;
}

export function mapUnknownRowToNormalized(
  row: unknown,
): NormalizedMistoreEvent | null {
  if (!row || typeof row !== "object") return null;
  const r = row as RawEventRow;
  const title =
    typeof r.navTitle === "string" ? stripHtmlTags(r.navTitle) : "";
  if (!title) return null;

  const dateFrom =
    typeof r.dateFrom === "string" ? r.dateFrom.trim() : undefined;
  const dateTo = typeof r.dateTo === "string" ? r.dateTo.trim() : undefined;
  let description: string | undefined;
  if (typeof r.comment === "string" && r.comment.trim()) {
    description = truncateUtf16(
      stripHtmlTags(r.comment),
      MAX_DESCRIPTION_CHARS,
    );
  }
  const floor = floorFromRow(r);
  const url = buildEventUrl(r.path);

  return {
    title,
    ...(floor ? { floor } : {}),
    ...(dateFrom ? { startDate: dateFrom } : {}),
    ...(dateTo ? { endDate: dateTo } : {}),
    ...(description ? { description } : {}),
    ...(url ? { url } : {}),
  };
}

function buildNormBlob(event: NormalizedMistoreEvent): string {
  return normalizeForQueryMatch(
    `${event.title} ${event.floor ?? ""} ${event.description ?? ""}`,
  );
}

/**
 * ユーザー入力（ひらがな・カタカナ・英字の表記）＋、該当が絞れるときは店頭ブランド CSV の和名・英名・カナを OR で使う。
 * 催事タイトルが「GUCCI」のみ等でも和文キーワードでヒットしやすくする。
 */
function collectNormTermsForMistoreEventSearch(
  query: string,
  flags: SearchVarianceFlags,
): string[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  if (!flags.mistoreEvents) {
    const t = normalizeForQueryMatch(trimmed);
    return t ? [t] : [];
  }

  const terms = new Set<string>();
  for (const v of normalizedQueryVariants(trimmed)) {
    if (v) terms.add(v);
  }
  if (terms.size === 0) {
    const fb = normalizeForQueryMatch(trimmed);
    if (fb) terms.add(fb);
  }

  const { locations } = searchShinjukuBrands(query, {
    queryVariance: flags.shinjukuBrand,
  });
  const distinctBrandIds = new Set(locations.map((l) => l.brandId));
  const expandAliases =
    locations.length > 0 &&
    distinctBrandIds.size > 0 &&
    distinctBrandIds.size <= MAX_BRAND_IDS_FOR_MISTORE_EVENT_ALIAS_EXPAND;

  if (expandAliases) {
    for (const loc of locations) {
      for (const piece of [loc.brandName, loc.brandNameEn, loc.brandNameKana]) {
        const n = normalizeForQueryMatch(piece);
        if (n) terms.add(n);
      }
    }
  }

  return [...terms];
}

/** 複数クエリ語句を渡したとき、各語句について展開した正規化語を集合で合算（全体で OR 一致用）。 */
function collectNormTermsForManyMistoreQueries(
  queries: string[],
  flags: SearchVarianceFlags,
): string[] {
  const termSet = new Set<string>();
  for (const q of queries) {
    for (const t of collectNormTermsForMistoreEventSearch(q, flags)) {
      if (t) termSet.add(t);
    }
  }
  return [...termSet];
}

function resolveMistoreEventQueryStrings(options: {
  query?: string;
  queries?: string[];
}): string[] {
  if (options.queries !== undefined) {
    return options.queries
      .filter((x): x is string => typeof x === "string")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const q = options.query;
  if (typeof q !== "string") return [];
  const t = q.trim();
  return t === "" ? [] : [t];
}

export function extractEventArray(body: unknown): unknown[] {
  if (Array.isArray(body)) return body;
  if (body && typeof body === "object") {
    const o = body as Record<string, unknown>;
    const items = o.items;
    if (Array.isArray(items)) return items;
    const channel = o.channel;
    if (channel && typeof channel === "object") {
      const chItems = (channel as { items?: unknown }).items;
      if (Array.isArray(chItems)) return chItems;
    }
  }
  return [];
}

function collectPreparedActiveEvents(
  rows: unknown[],
  now: Date,
): PreparedMistoreEvent[] {
  const out: PreparedMistoreEvent[] = [];
  for (const row of rows) {
    if (!isMistoreEventRowActiveAt(row, now)) continue;
    const event = mapUnknownRowToNormalized(row);
    if (!event) continue;
    out.push({ event, normBlob: buildNormBlob(event) });
  }
  return out;
}

async function httpGetEventsJson(): Promise<unknown> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(EVENTS_URL, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "chatmock-support-agent/1.0",
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(t);
  }

  if (!res.ok) {
    throw new Error(`mistore events HTTP ${res.status}`);
  }

  const rawText = await res.text();
  try {
    return rawText ? JSON.parse(rawText) : {};
  } catch {
    throw new Error("mistore events returned non-JSON");
  }
}

async function getPreparedActiveEvents(now: Date): Promise<PreparedMistoreEvent[]> {
  if (fetchCache && Date.now() < fetchCache.expiresAt) {
    return fetchCache.prepared;
  }
  const body = await httpGetEventsJson();
  const rows = extractEventArray(body);
  const prepared = collectPreparedActiveEvents(rows, now);
  fetchCache = {
    expiresAt: Date.now() + CACHE_TTL_MS,
    prepared,
  };
  return prepared;
}

export type SearchMistoreEventsResult = {
  events: NormalizedMistoreEvent[];
  truncated: boolean;
};

/**
 * 公式 events.json を取得し、開催中イベントを正規化。
 * `queries` または従来の単一 `query` で normBlob 部分一致により絞り込む。複数語句は OR。
 */
export async function searchMistoreEvents(options: {
  /** 単一クエリ（後方互換）。`queries` 指定時は無視 */
  query?: string;
  /** 複数キーワード。空配列は開催中の全件 */
  queries?: string[];
  now?: Date;
  /** 検索揺れ対応。未指定は両方 ON。 */
  searchVariance?: Partial<SearchVarianceFlags>;
}): Promise<SearchMistoreEventsResult> {
  const now = options.now ?? new Date();
  const sv = normalizeSearchVariance(options.searchVariance);
  const prepared = await getPreparedActiveEvents(now);
  const queryStrings = resolveMistoreEventQueryStrings(options);
  const terms =
    queryStrings.length > 0
      ? collectNormTermsForManyMistoreQueries(queryStrings, sv)
      : [];
  const pool =
    terms.length > 0
      ? prepared.filter((p) => terms.some((t) => t.length > 0 && p.normBlob.includes(t)))
      : prepared;

  const events: NormalizedMistoreEvent[] = [];
  let truncated = false;
  for (const p of pool) {
    events.push(p.event);
    if (events.length >= MAX_EVENTS_PER_QUERY) {
      truncated = true;
      break;
    }
  }
  return { events, truncated };
}

/** 後方互換・単純一覧用（query なしの search と同等） */
export async function fetchAndNormalizeCurrentEvents(
  now?: Date,
): Promise<NormalizedMistoreEvent[]> {
  const { events } = await searchMistoreEvents({ now });
  return events;
}
