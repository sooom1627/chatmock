import "server-only";

import { buildSystemInstructions } from "./instructions";
import { TOOL_SCHEMAS, createDefaultRegistry, filterToolSchemas } from "./tools";
import { loadModelConfig, createClient } from "./model/config";
import { buildModelInput } from "./types";
import type { AgentInput, AgentResult } from "./types";
import { normalizeSearchVariance } from "@/shared/types/search-variance";
import { DEFAULT_LOOP_CONFIG, executeLoop } from "./loop";
import { createTracer } from "./observability";
import { DEFAULT_OUTPUT_GUARDRAILS, runOutputGuardrails } from "./guardrails";

/**
 * エージェントのエントリポイント（ファサード）。
 * Model / Tools / Instructions+Guardrails の各コンポーネントを組み立て、ループを実行する。
 */
export async function runAgent(input: AgentInput): Promise<AgentResult> {
  const config = loadModelConfig();
  const client = createClient(config);
  const registry = createDefaultRegistry();
  const devTracer = createTracer();
  const onTrace = input.onTrace
    ? (event: Parameters<typeof devTracer>[0]) => {
        devTracer(event);
        input.onTrace!(event);
      }
    : devTracer;

  const modelInput = buildModelInput(
    input.userMessage,
    input.history,
    config.maxHistoryMessages,
  );

  const toolSchemas = filterToolSchemas(TOOL_SCHEMAS, input.enabledTools);
  const searchVariance = normalizeSearchVariance(input.searchVariance);

  const result = await executeLoop({
    client,
    modelConfig: config,
    loopConfig: DEFAULT_LOOP_CONFIG,
    registry,
    toolSchemas,
    instructions: buildSystemInstructions({ searchVariance }),
    input: modelInput,
    signal: input.signal,
    onTextDelta: input.onTextDelta,
    onTrace,
    searchVariance,
  });

  // Output Guardrails: 現フェーズはログのみ（ブロックしない）
  runOutputGuardrails(result.text, DEFAULT_OUTPUT_GUARDRAILS, onTrace);

  return result;
}
