import "server-only";

import type { TraceEvent } from "@/shared/types/trace";

export type { TraceEvent } from "@/shared/types/trace";

/**
 * トレースイベントを処理する関数を返す。
 * 開発環境では JSON として console.log に出力する。
 * 本番環境ではノーオペレーション（将来 OTel 等に差し替え可能）。
 */
export function createTracer(): (event: TraceEvent) => void {
  if (process.env.NODE_ENV !== "development") {
    return () => {};
  }
  return (event) => {
    console.log("[trace]", JSON.stringify(event));
  };
}
