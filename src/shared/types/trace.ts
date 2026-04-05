/**
 * エージェントループの各ステップで発火する構造化トレースイベント。
 * サーバ・クライアント両方からインポート可能（server-only なし）。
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
      rawOutput?: string;
      truncated?: boolean;
    }
  | { type: "loop_end"; rounds: number; textLength: number }
  | { type: "loop_error"; round: number; error: string }
  | { type: "guardrail_check"; name: string; pass: boolean; reason?: string };
