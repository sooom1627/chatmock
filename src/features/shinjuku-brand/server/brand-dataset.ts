import "server-only";

import { existsSync, readFileSync } from "fs";
import { join } from "path";

import type { ShinjukuBrandLocation } from "../types";

import { floorGuideTitleJa, floorGuideUrlForFloorCode } from "./floor-guide";

const MAX_LOCATIONS_PER_QUERY = 50;

/** リポジトリルートからの既定パス（next build の output trace と整合） */
const CSV_RELATIVE = join(
  "src",
  "features",
  "shinjuku-brand",
  "data",
  "shinjuku-brand.csv",
);

function resolveBrandCsvPath(): string {
  const candidates = [join(process.cwd(), CSV_RELATIVE)];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error(
    `shinjuku-brand.csv not found (cwd=${process.cwd()}; tried ${candidates.join(", ")})`,
  );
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
