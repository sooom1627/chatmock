import "server-only";

import { existsSync, readFileSync } from "fs";
import { join } from "path";

import type { NormalizedSearchHit } from "@/vertex-ai/types";

import type { ToolHandler } from "./registry";

const MAX_LOCATIONS_PER_QUERY = 50;

/** 公式フロアガイドのベース（`mainfloor1.html` 等と連番・B階段に結合） */
const SHINJUKU_SHOPS_BASE = "https://www.isetan.mistore.jp/shinjuku/shops";

/**
 * CSV の `floor` と対応が取れないコード（30〜38 など）向けの総合フロアガイド。
 * チャットでもフォールバックとして利用する。
 */
export const SHINJUKU_SHOPS_INDEX_URL = `${SHINJUKU_SHOPS_BASE}.html`;

/**
 * CSV の `floor`（2桁コード）から、**その売場が属するフロア**の公式フロアガイド URL を返す。
 *
 * - `00` 本館B1 / `01`〜`07` 本館1〜7階 / `10` 本館化粧品系（2階案内に寄せる）
 * - `20` メンズ館B1 / `21`〜`28` メンズ館1〜8階
 * - 上記以外 → {@link SHINJUKU_SHOPS_INDEX_URL}
 */
export function floorGuideUrlForFloorCode(floorRaw: string): string {
  const f = floorRaw.trim().padStart(2, "0");
  if (!/^\d{2}$/.test(f)) {
    return SHINJUKU_SHOPS_INDEX_URL;
  }
  if (f === "00") {
    return `${SHINJUKU_SHOPS_BASE}/mainfloorB1.html`;
  }
  if (/^0[1-7]$/.test(f)) {
    return `${SHINJUKU_SHOPS_BASE}/mainfloor${parseInt(f, 10)}.html`;
  }
  if (f === "10") {
    return `${SHINJUKU_SHOPS_BASE}/mainfloor2.html`;
  }
  if (f === "20") {
    return `${SHINJUKU_SHOPS_BASE}/mensfloorB1.html`;
  }
  if (/^2[1-8]$/.test(f)) {
    const n = parseInt(f, 10) - 20;
    return `${SHINJUKU_SHOPS_BASE}/mensfloor${n}.html`;
  }
  return SHINJUKU_SHOPS_INDEX_URL;
}

/** {@link floorGuideUrlForFloorCode} に対応する日本語フロア表記（参照タイトル・ツール JSON 用） */
export function floorGuideTitleJa(floorRaw: string): string {
  const f = floorRaw.trim().padStart(2, "0");
  if (!/^\d{2}$/.test(f)) {
    return "フロアガイド";
  }
  if (f === "00") {
    return "本館B1階";
  }
  if (/^0[1-7]$/.test(f)) {
    return `本館${parseInt(f, 10)}階`;
  }
  if (f === "10") {
    return "本館2階（化粧品フロア付近）";
  }
  if (f === "20") {
    return "メンズ館B1階";
  }
  if (/^2[1-8]$/.test(f)) {
    return `メンズ館${parseInt(f, 10) - 20}階`;
  }
  return "フロア一覧";
}

/** リポジトリルートからの既定パス（next build の output trace と整合） */
const CSV_RELATIVE = join("src", "brand-data", "shinjuku-brand.csv");

function resolveBrandCsvPath(): string {
  const candidates = [
    join(/* turbopackIgnore: true */ process.cwd(), CSV_RELATIVE),
    join(/* turbopackIgnore: true */ process.cwd(), "brand-data", "shinjuku-brand.csv"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error(
    `shinjuku-brand.csv not found (cwd=${process.cwd()}; tried ${candidates.join(", ")})`,
  );
}

export type ShinjukuBrandLocation = {
  brandId: string;
  brandName: string;
  brandNameEn: string;
  brandNameKana: string;
  category: string;
  floor: string;
  okaiba: string;
  ecGroupName: string;
  tel?: string;
  /** CSV `floor` に対応する公式フロアガイド URL（館・階ごと） */
  floorGuideUrl: string;
  /** フロア表示名（本館1階・メンズ館3階など） */
  floorGuideTitle: string;
};

function floorGuideReferenceHit(
  loc: ShinjukuBrandLocation,
): NormalizedSearchHit {
  return {
    title: `伊勢丹新宿店｜${loc.floorGuideTitle}`,
    url: loc.floorGuideUrl,
    snippet: `${loc.brandName}（${loc.okaiba}・${loc.category}）の売場があるフロアの公式案内です。`,
  };
}

type BrandCsvRow = {
  brandId: string;
  brandName: string;
  brandNameEn: string;
  brandNameKana: string;
  brandNameMeta: string;
  floor: string;
  okaiba: string;
  ecGroupName: string;
  category: string;
  tel: string;
  status: string;
  startDate: string;
  endDate: string;
};

type PreparedBrandRow = {
  row: BrandCsvRow;
  /** ブランド系4列を連結・正規化した検索用バルク（部分一致はこれに対して行う） */
  normBlob: string;
};

type BrandDataset = {
  prepared: PreparedBrandRow[];
  /** 正規化キー（和名・英名・カナのいずれかと完全一致）→ prepared インデックス */
  brandKeyIndex: Map<string, number[]>;
};

let datasetCache: BrandDataset | null = null;

/**
 * RFC 4180 風: ダブルクォートで囲まれたフィールド内のカンマを許容する。
 */
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let i = 0;
  let inQuotes = false;
  while (i < line.length) {
    const c = line[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      cur += c;
      i += 1;
    } else if (c === '"') {
      inQuotes = true;
      i += 1;
    } else if (c === ",") {
      out.push(cur);
      cur = "";
      i += 1;
    } else {
      cur += c;
      i += 1;
    }
  }
  out.push(cur);
  return out;
}

function parseAllCsvRows(): BrandCsvRow[] {
  const path = resolveBrandCsvPath();
  let text = readFileSync(path, "utf8");
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length < 2) {
    return [];
  }
  const header = parseCsvLine(lines[0]!).map((cell) => cell.replace(/^\ufeff/, "").trim());
  const col = (name: string): number => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`shinjuku-brand.csv: missing column "${name}"`);
    return i;
  };
  const I = {
    brandId: col("brand_id"),
    brandName: col("brand_name"),
    brandNameEn: col("brand_name_en"),
    brandNameKana: col("brand_name_kana"),
    brandNameMeta: col("brand_name_meta"),
    floor: col("floor"),
    okaiba: col("okaiba"),
    ecGroupName: col("ec_group_name"),
    category: col("category"),
    tel: col("tel"),
    status: col("status"),
    startDate: col("start_date"),
    endDate: col("end_date"),
  };
  const rows: BrandCsvRow[] = [];
  for (let li = 1; li < lines.length; li += 1) {
    const cells = parseCsvLine(lines[li]!);
    const get = (idx: number) => (cells[idx] ?? "").trim();
    rows.push({
      brandId: get(I.brandId),
      brandName: get(I.brandName),
      brandNameEn: get(I.brandNameEn),
      brandNameKana: get(I.brandNameKana),
      brandNameMeta: get(I.brandNameMeta),
      floor: get(I.floor),
      okaiba: get(I.okaiba),
      ecGroupName: get(I.ecGroupName),
      category: get(I.category),
      tel: get(I.tel),
      status: get(I.status),
      startDate: get(I.startDate),
      endDate: get(I.endDate),
    });
  }
  return rows;
}

function normalizeForMatch(s: string): string {
  return s.trim().normalize("NFKC").toLowerCase();
}

/**
 * `status===true` の行だけを前処理し、ブランドキー索引を付与する（照会はこのインデックス＋バルク部分一致）。
 */
function buildBrandDataset(allRows: BrandCsvRow[]): BrandDataset {
  const prepared: PreparedBrandRow[] = [];
  for (const row of allRows) {
    if (row.status.toLowerCase() !== "true") continue;
    const normBlob = normalizeForMatch(
      `${row.brandName} ${row.brandNameEn} ${row.brandNameKana} ${row.brandNameMeta}`,
    );
    prepared.push({ row, normBlob });
  }
  const brandKeyIndex = new Map<string, number[]>();
  for (let i = 0; i < prepared.length; i += 1) {
    const { row } = prepared[i]!;
    const keySet = new Set<string>();
    const nm = normalizeForMatch(row.brandName);
    const en = normalizeForMatch(row.brandNameEn);
    const kn = normalizeForMatch(row.brandNameKana);
    if (nm) keySet.add(nm);
    if (en) keySet.add(en);
    if (kn) keySet.add(kn);
    for (const k of keySet) {
      let arr = brandKeyIndex.get(k);
      if (!arr) {
        arr = [];
        brandKeyIndex.set(k, arr);
      }
      arr.push(i);
    }
  }
  return { prepared, brandKeyIndex };
}

function getBrandDataset(): BrandDataset {
  if (datasetCache) return datasetCache;
  const rows = parseAllCsvRows();
  datasetCache = buildBrandDataset(rows);
  return datasetCache;
}

function yyyymmddTokyoToday(): number {
  const d = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value ?? "0";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return parseInt(`${y}${m}${day}`, 10);
}

function isActiveForToday(startRaw: string, endRaw: string, today: number): boolean {
  const start = parseInt(startRaw, 10);
  const end = parseInt(endRaw, 10);
  const hasStart = Number.isFinite(start) && start > 0;
  const hasEnd = Number.isFinite(end) && end > 0 && end < 99_999_999;
  if (hasStart && today < start!) return false;
  if (hasEnd && today > end!) return false;
  return true;
}

function toLocation(row: BrandCsvRow): ShinjukuBrandLocation {
  const tel = row.tel.trim();
  const floorGuideTitle = floorGuideTitleJa(row.floor);
  return {
    brandId: row.brandId,
    brandName: row.brandName,
    brandNameEn: row.brandNameEn,
    brandNameKana: row.brandNameKana,
    category: row.category,
    floor: row.floor,
    okaiba: row.okaiba,
    ecGroupName: row.ecGroupName,
    floorGuideUrl: floorGuideUrlForFloorCode(row.floor),
    floorGuideTitle,
    ...(tel ? { tel } : {}),
  };
}

function mergeReferenceHit(
  collected: NormalizedSearchHit[],
  hit: NormalizedSearchHit,
): void {
  const url = typeof hit.url === "string" ? hit.url.trim() : "";
  if (!url || collected.some((h) => h.url === url)) {
    return;
  }
  collected.push(hit);
}

/**
 * インデックス照会: ブランドキー完全一致があればその行集合のみ走査、なければ normBlob 部分一致で全走査。
 */
export function searchShinjukuBrands(query: string): {
  locations: ShinjukuBrandLocation[];
  truncated: boolean;
} {
  const { prepared, brandKeyIndex } = getBrandDataset();
  const queryNorm = normalizeForMatch(query);
  if (!queryNorm) {
    return { locations: [], truncated: false };
  }
  const today = yyyymmddTokyoToday();
  const keyHits = brandKeyIndex.get(queryNorm);
  const matched: ShinjukuBrandLocation[] = [];
  let truncated = false;

  const visitIndex = (i: number) => {
    const pr = prepared[i]!;
    if (!isActiveForToday(pr.row.startDate, pr.row.endDate, today)) {
      return;
    }
    matched.push(toLocation(pr.row));
    if (matched.length >= MAX_LOCATIONS_PER_QUERY) {
      truncated = true;
    }
  };

  if (keyHits && keyHits.length > 0) {
    for (const i of keyHits) {
      visitIndex(i);
      if (truncated) break;
    }
    return { locations: matched, truncated };
  }

  for (let i = 0; i < prepared.length; i += 1) {
    const pr = prepared[i]!;
    if (!isActiveForToday(pr.row.startDate, pr.row.endDate, today)) {
      continue;
    }
    if (!pr.normBlob.includes(queryNorm)) {
      continue;
    }
    visitIndex(i);
    if (truncated) break;
  }

  return { locations: matched, truncated };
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
        context.collectedSources.map((h) =>
          typeof h.url === "string" ? h.url.trim() : "",
        ),
      );
      for (const loc of locations) {
        const u = loc.floorGuideUrl.trim();
        if (!u || seenRef.has(u)) {
          continue;
        }
        seenRef.add(u);
        mergeReferenceHit(
          context.collectedSources,
          floorGuideReferenceHit(loc),
        );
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
