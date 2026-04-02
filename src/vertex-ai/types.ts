/** モデルへ渡す前に正規化した検索ヒット */
export type NormalizedSearchHit = {
  title: string;
  url: string;
  snippet: string;
  score?: number;
};
