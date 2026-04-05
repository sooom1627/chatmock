import "server-only";

/**
 * エージェントループの各ステップで発火する構造化トレースイベント。
 * 開発時は console.log に出力する。将来は OpenTelemetry 等へのブリッジポイントになる。
 */
export type TraceEvent =
  | { type: "loop_start"; historyLength: number; inputLength: number }
  | { type: "model_call"; round: number }
  | { type: "tool_call"; round: number; toolName: string; args: string }
  | {
      type: "tool_result";
      round: number;
      toolName: string;
      hitCount?: number;
      error?: string;
      durationMs: number;
    }
  | { type: "loop_end"; rounds: number; textLength: number }
  | { type: "loop_error"; round: number; error: string }
  | { type: "guardrail_check"; name: string; pass: boolean; reason?: string };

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
