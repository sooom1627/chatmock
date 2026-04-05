/**
 * Discovery Engine の検索結果を、LLM / ツール出力向けに正規化した 1 件。
 * 生 HTML や長大テキストは `searchSupportDocs` で除去・切り詰め済み（AGENTS.md のツール契約と整合）。
 */
export type NormalizedSearchHit = {
  title: string;
  url: string;
  snippet: string;
  score?: number;
};
