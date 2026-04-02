import "server-only";

import type { NormalizedSearchHit } from "./types";

export type VertexSearchParams = {
  query: string;
  topK?: number;
};

/**
 * Vertex AI Search（Discovery Engine）を呼び、正規化された結果を返す。
 */
export async function searchSupportDocs(
  _params: VertexSearchParams,
): Promise<NormalizedSearchHit[]> {
  void _params;
  throw new Error("searchSupportDocs is not implemented yet");
}
