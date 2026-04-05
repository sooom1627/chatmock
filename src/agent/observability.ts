import "server-only";

import type { TraceEvent } from "@/shared/types/trace";

export type { TraceEvent } from "@/shared/types/trace";

/**
 * トレースイベントを処理する関数を返す。
 * 将来 OTel 等に差し替え可能。現在はノーオペレーション。
 */
export function createTracer(): (event: TraceEvent) => void {
  return () => {};
}
