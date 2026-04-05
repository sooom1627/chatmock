import "server-only";

import type OpenAI from "openai";
import type {
  Response,
  ResponseInput,
  ResponseOutputItem,
  ResponseFunctionToolCall,
  FunctionTool,
} from "openai/resources/responses/responses";

import type { ModelConfig } from "./model/config";
import type { ToolRegistry, ToolContext } from "./tools";
import { executeToolCall } from "./tools";
import type { AgentResult } from "./types";
import type { SearchVarianceFlags } from "@/shared/types/search-variance";
import type { TraceEvent } from "./observability";

export type LoopConfig = {
  maxRounds: number;
  exceededMessage: string;
};

export const DEFAULT_LOOP_CONFIG: LoopConfig = {
  maxRounds: 8,
  exceededMessage: "処理が長くなりすぎたため、回答を完了できませんでした。",
};

const TRACE_RAW_OUTPUT_MAX_CHARS = 2000;

/** チャット下部「参照」に出すリンクの最大件数（複数回検索で蓄積してもこれ以上は送らない） */
const MAX_REFERENCE_SOURCES = 5;

function capReferenceSources(sources: AgentResult["sources"]): AgentResult["sources"] {
  if (sources.length <= MAX_REFERENCE_SOURCES) return sources;
  return sources.slice(0, MAX_REFERENCE_SOURCES);
}

function isFunctionToolCall(
  item: ResponseOutputItem,
): item is ResponseFunctionToolCall {
  return item.type === "function_call";
}

function assertResponseHealthy(response: Response): void {
  if (response.error) {
    console.error("[loop] OpenAI response.error", response.error);
    throw new Error("OpenAI response failed");
  }
  const status = response.status;
  if (status === "failed" || status === "cancelled") {
    console.error("[loop] OpenAI response status", status);
    throw new Error("OpenAI response failed");
  }
}

async function streamResponseRound(
  client: OpenAI,
  params: {
    model: string;
    temperature: number;
    instructions: string;
    tools: FunctionTool[];
    input: ResponseInput;
    previous_response_id?: string;
    max_output_tokens?: number;
  },
  requestOpts: { signal?: AbortSignal } | undefined,
  onTextDelta?: (delta: string) => void,
): Promise<Response> {
  const rs = client.responses.stream(
    {
      model: params.model,
      instructions: params.instructions,
      tools: params.tools,
      input: params.input,
      temperature: params.temperature,
      ...(params.max_output_tokens != null
        ? { max_output_tokens: params.max_output_tokens }
        : {}),
      ...(params.previous_response_id != null
        ? { previous_response_id: params.previous_response_id }
        : {}),
    },
    requestOpts,
  );
  if (onTextDelta != null) {
    rs.on("response.output_text.delta", (ev) => {
      onTextDelta(ev.delta);
    });
  }
  return (await rs.finalResponse()) as unknown as Response;
}

/**
 * OpenAI Responses API のツールループを実行し、最終テキストと収集済み参照元を返す。
 *
 * - `onTextDelta` はストリームイベントリスナー内で直接呼ばれ、SSE へのトークン送出と同期する。
 * - `onTrace` は各ステップで構造化イベントを報告する（observability）。
 */
export async function executeLoop(params: {
  client: OpenAI;
  modelConfig: ModelConfig;
  loopConfig: LoopConfig;
  registry: ToolRegistry;
  toolSchemas: FunctionTool[];
  instructions: string;
  input: ResponseInput;
  signal?: AbortSignal;
  onTextDelta?: (delta: string) => void;
  onTrace?: (event: TraceEvent) => void;
  searchVariance: SearchVarianceFlags;
}): Promise<AgentResult> {
  const {
    client,
    modelConfig,
    loopConfig,
    registry,
    toolSchemas,
    instructions,
    input,
    signal,
    onTextDelta,
    onTrace,
    searchVariance,
  } = params;

  const requestOpts = signal ? { signal } : undefined;
  const toolContext: ToolContext = {
    collectedSources: [],
    searchVariance,
  };

  onTrace?.({ type: "loop_start", historyLength: Array.isArray(input) ? input.length - 1 : 0, inputLength: Array.isArray(input) ? input.length : 0 });
  onTrace?.({ type: "model_call", round: 0 });

  let response = await streamResponseRound(
    client,
    {
      model: modelConfig.model,
      temperature: modelConfig.temperature,
      instructions,
      tools: toolSchemas,
      input,
      max_output_tokens: modelConfig.maxOutputTokens,
    },
    requestOpts,
    onTextDelta,
  );

  let rounds = 0;
  while (rounds < loopConfig.maxRounds) {
    assertResponseHealthy(response);

    const calls = response.output.filter(isFunctionToolCall);
    if (calls.length === 0) {
      const text = response.output_text ?? "";
      onTrace?.({ type: "loop_end", rounds, textLength: text.length });
      return { text, sources: capReferenceSources(toolContext.collectedSources) };
    }

    const toolOutputs: ResponseInput = await Promise.all(
      calls.map(async (c) => {
        const start = Date.now();
        onTrace?.({ type: "tool_call", round: rounds, toolName: c.name, args: c.arguments });
        const result = await executeToolCall(registry, c, toolContext);
        const durationMs = Date.now() - start;
        const rawStr =
          typeof result === "object" && "output" in result
            ? String((result as { output: unknown }).output)
            : "{}";
        const isTruncated = rawStr.length > TRACE_RAW_OUTPUT_MAX_CHARS;
        const rawOutput = isTruncated
          ? rawStr.slice(0, TRACE_RAW_OUTPUT_MAX_CHARS)
          : rawStr;
        try {
          const out = JSON.parse(rawStr) as { hits?: unknown[]; error?: string };
          onTrace?.({
            type: "tool_result",
            round: rounds,
            toolName: c.name,
            hitCount: Array.isArray(out.hits) ? out.hits.length : undefined,
            error: out.error,
            durationMs,
            rawOutput,
            truncated: isTruncated || undefined,
          });
        } catch {
          onTrace?.({
            type: "tool_result",
            round: rounds,
            toolName: c.name,
            durationMs,
            rawOutput,
            truncated: isTruncated || undefined,
          });
        }
        return result;
      }),
    );

    rounds += 1;
    onTrace?.({ type: "model_call", round: rounds });

    response = await streamResponseRound(
      client,
      {
        model: modelConfig.model,
        temperature: modelConfig.temperature,
        instructions,
        tools: toolSchemas,
        input: toolOutputs,
        previous_response_id: response.id,
        max_output_tokens: modelConfig.maxOutputTokens,
      },
      requestOpts,
      onTextDelta,
    );
  }

  assertResponseHealthy(response);
  console.error("[loop] Max tool rounds exceeded");
  const text =
    response.output_text?.trim() || loopConfig.exceededMessage;
  onTrace?.({ type: "loop_end", rounds, textLength: text.length });
  return { text, sources: capReferenceSources(toolContext.collectedSources) };
}
