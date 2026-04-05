/**
 * mistore_events / shinjuku_brand の検索揺れ対応（正規化・別表記・指示文）。
 * クライアント・API・エージェントで共通。
 */
export type SearchVarianceFlags = {
  mistoreEvents: boolean;
  shinjukuBrand: boolean;
};

export const DEFAULT_SEARCH_VARIANCE: SearchVarianceFlags = {
  mistoreEvents: true,
  shinjukuBrand: true,
};

export function normalizeSearchVariance(
  partial?: Partial<SearchVarianceFlags>,
): SearchVarianceFlags {
  return {
    mistoreEvents: partial?.mistoreEvents !== false,
    shinjukuBrand: partial?.shinjukuBrand !== false,
  };
}
