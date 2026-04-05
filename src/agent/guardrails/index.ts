import "server-only";

import type { OutputGuardrail } from "./types";
import { urlDomainGuardrail, internalLeakGuardrail } from "./output";
import type { TraceEvent } from "../observability";

export type { GuardrailResult, InputGuardrail, OutputGuardrail, ToolGuardrail } from "./types";

/** デフォルトの出力ガードレールセット。 */
export const DEFAULT_OUTPUT_GUARDRAILS: OutputGuardrail[] = [
  urlDomainGuardrail,
  internalLeakGuardrail,
];

/**
 * 出力ガードレールを全て実行する。
 * 現フェーズでは **ログのみ**（ブロックしない）。
 * 将来 `pass: false` 時にレスポンスを差し替える場合はここを変更する。
 */
export function runOutputGuardrails(
  output: string,
  guardrails: OutputGuardrail[],
  onTrace?: (event: TraceEvent) => void,
): void {
  for (const g of guardrails) {
    const result = g.execute(output);
    onTrace?.({
      type: "guardrail_check",
      name: g.name,
      pass: result.pass,
      reason: result.pass ? undefined : result.reason,
    });
    if (!result.pass) {
      console.warn(`[guardrails] ${g.name} FAIL — ${result.reason}`);
    }
  }
}
