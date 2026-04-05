import "server-only";

import type { NormalizedSearchHit } from "@/vertex-ai/types";
import type { ToolHandler } from "./registry";

const EVENTS_URL =
  "https://www.mistore.jp/store/shinjuku/rss/site/events.json?ded=1";
const STORE_PAGE_BASE = "https://www.mistore.jp/store";

const FETCH_TIMEOUT_MS = 12_000;
const MAX_DESCRIPTION_CHARS = 600;

export type NormalizedMistoreEvent = {
  title: string;
  floor?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
  url?: string;
};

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

function stripHtmlTags(s: string): string {
  return s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function truncateUtf16(s: string, maxChars: number): string {
  if (s.length <= maxChars) return s;
  return s.slice(0, maxChars).trimEnd() + "…";
}

function parseTokyoDateTime(s: unknown): Date | null {
  if (typeof s !== "string") return null;
  const trimmed = s.trim();
  if (!trimmed) return null;
  const m =
    /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?$/.exec(trimmed);
  if (!m) return null;
  const [, y, mo, d, hh = "00", mm = "00"] = m;
  return new Date(
    `${y}-${mo}-${d}T${hh}:${mm}:00+09:00`,
  );
}

function isActiveNow(
  row: RawEventRow,
  now: Date,
): boolean {
  if (String(row.schedule ?? "").toLowerCase() !== "on") {
    return false;
  }
  const from = parseTokyoDateTime(row.dateFrom);
  const to = parseTokyoDateTime(row.dateTo);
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

function mapRow(row: unknown): NormalizedMistoreEvent | null {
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

function extractEventArray(body: unknown): unknown[] {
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

function mergeEventSourcesInto(
  collected: NormalizedSearchHit[],
  events: NormalizedMistoreEvent[],
): void {
  const seen = new Set(collected.map((h) => h.url));
  for (const ev of events) {
    const url = typeof ev.url === "string" ? ev.url.trim() : "";
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const parts: string[] = [];
    if (ev.floor) parts.push(ev.floor);
    if (ev.startDate || ev.endDate) {
      parts.push(
        [ev.startDate, ev.endDate].filter(Boolean).join(" 〜 "),
      );
    }
    if (ev.description) parts.push(ev.description);
    const snippet = truncateUtf16(
      parts.filter(Boolean).join(" · ") || ev.title,
      MAX_DESCRIPTION_CHARS,
    );
    collected.push({ title: ev.title, url, snippet });
  }
}

/**
 * 公式 events.json を取得し、開催中（schedule=on かつ現在時刻が期間内）のイベントのみ正規化する。
 */
export async function fetchAndNormalizeCurrentEvents(): Promise<
  NormalizedMistoreEvent[]
> {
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
  let body: unknown;
  try {
    body = rawText ? JSON.parse(rawText) : {};
  } catch {
    throw new Error("mistore events returned non-JSON");
  }

  const rows = extractEventArray(body);
  const now = new Date();
  const out: NormalizedMistoreEvent[] = [];

  for (const row of rows) {
    if (!isActiveNow(row as RawEventRow, now)) continue;
    const mapped = mapRow(row);
    if (mapped) out.push(mapped);
  }

  return out;
}

/**
 * `mistore_events` ツールの実行ハンドラ。
 */
export const mistoreEventsHandler: ToolHandler = async (call, context) => {
  try {
    const events = await fetchAndNormalizeCurrentEvents();
    mergeEventSourcesInto(context.collectedSources, events);
    if (process.env.NODE_ENV === "development") {
      console.log("[tools/mistore-events]", {
        eventCount: events.length,
        events,
      });
    }
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({ events }),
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
