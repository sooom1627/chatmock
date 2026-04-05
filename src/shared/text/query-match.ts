/**
 * 店頭ブランド・催事イベントなど、日本語＋英字が混じる名前検索用の正規化。
 * NFKC・trim・英字は小文字化。
 */
export function normalizeForQueryMatch(s: string): string {
  return s.trim().normalize("NFKC").toLowerCase();
}

/** ひらがな（U+3041–3096）を対応するカタカナに寄せる */
export function hiraganaToKatakana(s: string): string {
  return s.replace(/[\u3041-\u3096]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0)! + 0x60),
  );
}

/**
 * 照合に使う正規化済みクエリ候補（重複除去）。
 * ひらがなを含むときはカタカナ案も足し、CSV・公式表記のカタカナ列とのブレを減らす。
 */
export function normalizedQueryVariants(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const out = new Set<string>();
  const primary = normalizeForQueryMatch(trimmed);
  if (primary) out.add(primary);

  if (/[\u3041-\u3096]/.test(trimmed)) {
    const kt = normalizeForQueryMatch(hiraganaToKatakana(trimmed));
    if (kt) out.add(kt);
  }

  return [...out];
}
