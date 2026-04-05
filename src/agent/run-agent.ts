import "server-only";

import type OpenAI from "openai";
import type {
  Response,
  ResponseInput,
  ResponseOutputItem,
  ResponseFunctionToolCall,
} from "openai/resources/responses/responses";
import type { FunctionTool } from "openai/resources/responses/responses";

import { SYSTEM_INSTRUCTIONS } from "./instructions";
import { TOOL_SCHEMAS, createDefaultRegistry, executeToolCall } from "./tools";
import type { ToolContext } from "./tools";
import { loadModelConfig, createClient } from "./model/config";
import { buildModelInput } from "./types";
import type { AgentInput, AgentResult } from "./types";

const MAX_TOOL_ROUNDS = 8;

function isFunctionToolCall(
  item: ResponseOutputItem,
): item is ResponseFunctionToolCall {
  return item.type === "function_call";
}

function assertResponseHealthy(response: Response): void {
  if (response.error) {
    console.error("[run-agent] OpenAI response.error", response.error);
    throw new Error("OpenAI response failed");
  }
  const status = response.status;
  if (status === "failed" || status === "cancelled") {
    console.error("[run-agent] OpenAI response status", status);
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
 * OpenAI Responses API + `vertex_search` の tool ループ。最終テキストと、検索で得た参照元（URL 重複排除済み）を返す。
 * `onTextDelta` は OpenAI ストリームのイベントリスナー内で直接呼ばれ、トークン受信と同時に SSE へ送出される。
 */
export async function runAgent(input: AgentInput): Promise<AgentResult> {
  const config = loadModelConfig();
  const client = createClient(config);
  const registry = createDefaultRegistry();

  if (process.env.NODE_ENV === "development") {
    console.log("[run-agent] start", {
      historyLength: input.history?.length ?? 0,
    });
  }

  const modelInput = buildModelInput(
    input.userMessage,
    input.history,
    config.maxHistoryMessages,
  );

  const requestOpts = input.signal ? { signal: input.signal } : undefined;
  const toolContext: ToolContext = { collectedSources: [] };

  let response = await streamResponseRound(
    client,
    {
      model: config.model,
      temperature: config.temperature,
      instructions: SYSTEM_INSTRUCTIONS,
      tools: TOOL_SCHEMAS,
      input: modelInput,
      max_output_tokens: config.maxOutputTokens,
    },
    requestOpts,
    input.onTextDelta,
  );

  let rounds = 0;
  while (rounds < MAX_TOOL_ROUNDS) {
    assertResponseHealthy(response);

    const calls = response.output.filter(isFunctionToolCall);
    if (calls.length === 0) {
      return {
        text: response.output_text ?? "",
        sources: toolContext.collectedSources,
      };
    }

    const toolOutputs: ResponseInput = await Promise.all(
      calls.map((c) => executeToolCall(registry, c, toolContext)),
    );

    response = await streamResponseRound(
      client,
      {
        model: config.model,
        temperature: config.temperature,
        instructions: SYSTEM_INSTRUCTIONS,
        tools: TOOL_SCHEMAS,
        input: toolOutputs,
        previous_response_id: response.id,
        max_output_tokens: config.maxOutputTokens,
      },
      requestOpts,
      input.onTextDelta,
    );
    rounds += 1;
  }

  assertResponseHealthy(response);
  console.error("[run-agent] Max tool rounds exceeded");
  return {
    text:
      response.output_text?.trim() ||
      "処理が長くなりすぎたため、回答を完了できませんでした。",
    sources: toolContext.collectedSources,
  };
}
