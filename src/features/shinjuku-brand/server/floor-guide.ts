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
