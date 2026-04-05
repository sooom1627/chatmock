import "server-only";

import OpenAI from "openai";
import type {
  Response,
  ResponseFunctionToolCall,
  ResponseInput,
  ResponseOutputItem,
} from "openai/resources/responses/responses";

import { SYSTEM_INSTRUCTIONS } from "./instructions";
import { TOOLS, VERTEX_SEARCH_TOOL_NAME } from "./tools";
import { searchSupportDocs } from "@/vertex-ai/search";
import type { NormalizedSearchHit } from "@/vertex-ai/types";

const MAX_TOOL_ROUNDS = 8;

const DEFAULT_CHAT_HISTORY_MAX_MESSAGES = 30;

const DEFAULT_MAX_OUTPUT_TOKENS = 1024;

const logVertexDev =
  process.env.NODE_ENV === "development"
    ? (label: string, data: unknown) => {
        console.log(`[run-agent] ${label}`, data);
      }
    : () => {};

function isFunctionToolCall(
  item: ResponseOutputItem,
): item is ResponseFunctionToolCall {
  return item.type === "function_call";
}

function parseMaxHistoryMessages(): number {
  const raw = process.env.CHAT_HISTORY_MAX_MESSAGES;
  if (raw === undefined || raw === "") {
    return DEFAULT_CHAT_HISTORY_MAX_MESSAGES;
  }
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) {
    return DEFAULT_CHAT_HISTORY_MAX_MESSAGES;
  }
  return n;
}

function parseMaxOutputTokens(): number {
  const raw = process.env.OPENAI_MAX_OUTPUT_TOKENS;
  if (raw === undefined || raw === "") {
    return DEFAULT_MAX_OUTPUT_TOKENS;
  }
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) {
    return DEFAULT_MAX_OUTPUT_TOKENS;
  }
  return n;
}

type ChatHistoryRole = "user" | "assistant";

function sanitizeHistory(
  history: { role: string; content: string }[] | undefined,
): { role: ChatHistoryRole; content: string }[] {
  if (!history?.length) {
    return [];
  }
  const out: { role: ChatHistoryRole; content: string }[] = [];
  for (const item of history) {
    if (item.role !== "user" && item.role !== "assistant") {
      continue;
    }
    if (typeof item.content !== "string") {
      continue;
    }
    const content = item.content.trim();
    if (!content) {
      continue;
    }
    out.push({ role: item.role, content });
  }
  return out;
}

/**
 * 最新ユーザー発話は `userMessage` を正とし、Responses API 向け入力配列を組み立てる。
 */
function buildModelInput(
  userMessage: string,
  history: { role: string; content: string }[] | undefined,
): ResponseInput {
  const max = parseMaxHistoryMessages();
  const sanitized = sanitizeHistory(history);
  const canonical = userMessage.trim();

  let items: { role: ChatHistoryRole; content: string }[];
  if (sanitized.length === 0) {
    items = [{ role: "user", content: canonical }];
  } else {
    const last = sanitized[sanitized.length - 1];
    if (last.role === "user") {
      items = [
        ...sanitized.slice(0, -1),
        { role: "user", content: canonical },
      ];
    } else {
      items = [...sanitized, { role: "user", content: canonical }];
    }
  }

  const sliced = items.length > max ? items.slice(-max) : items;

  if (process.env.NODE_ENV === "development") {
    console.log("[run-agent] model input messages", sliced.length);
  }

  return sliced;
}

function mergeSearchHitsInto(
  collected: NormalizedSearchHit[],
  hits: NormalizedSearchHit[],
): void {
  const seen = new Set(collected.map((h) => h.url));
  for (const hit of hits) {
    const url = typeof hit.url === "string" ? hit.url.trim() : "";
    if (!url || seen.has(url)) {
      continue;
    }
    seen.add(url);
    collected.push(hit);
  }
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

async function runVertexSearchOutput(
  call: ResponseFunctionToolCall,
  collectedSources: NormalizedSearchHit[],
): Promise<ResponseInput[number]> {
  let query: string;
  let topK: number | undefined;
  try {
    const parsed = JSON.parse(call.arguments) as {
      query?: unknown;
      top_k?: unknown;
    };
    if (typeof parsed.query !== "string" || !parsed.query.trim()) {
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "invalid_arguments",
          message: "Missing or invalid query.",
        }),
      };
    }
    query = parsed.query.trim();
    if (parsed.top_k !== undefined) {
      const n = Number(parsed.top_k);
      if (Number.isInteger(n) && n >= 1 && n <= 10) {
        topK = n;
      }
    }
  } catch {
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "invalid_arguments",
        message: "Could not parse tool arguments.",
      }),
    };
  }

  try {
    const hits = await searchSupportDocs({ query, topK });
    mergeSearchHitsInto(collectedSources, hits);
    logVertexDev("vertex_search ← normalized hits", {
      query,
      topK,
      hitCount: hits.length,
      hits,
    });
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({ hits }),
    };
  } catch (e) {
    console.error("[run-agent] Vertex search failed", e);
    logVertexDev("vertex_search ← error (tool output is search_failed JSON)", {
      query,
      topK,
    });
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "search_failed",
        message: "Search could not be completed.",
      }),
    };
  }
}

async function streamResponseRound(
  client: OpenAI,
  params: {
    model: string;
    instructions: string;
    tools: typeof TOOLS;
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
      temperature: 0.3,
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

async function toolOutputForCall(
  call: ResponseFunctionToolCall,
  collectedSources: NormalizedSearchHit[],
): Promise<ResponseInput[number]> {
  if (call.name === VERTEX_SEARCH_TOOL_NAME) {
    return runVertexSearchOutput(call, collectedSources);
  }
  console.error("[run-agent] Unknown tool", call.name);
  return {
    type: "function_call_output",
    call_id: call.call_id,
    output: JSON.stringify({
      error: "unknown_tool",
      name: call.name,
      message: "This tool is not available.",
    }),
  };
}

/**
 * OpenAI Responses API + `vertex_search` の tool ループ。最終テキストと、検索で得た参照元（URL 重複排除済み）を返す。
 * `onTextDelta` は OpenAI ストリームのイベントリスナー内で直接呼ばれ、トークン受信と同時に SSE へ送出される。
 */
export async function runAgent(input: {
  userMessage: string;
  history?: { role: string; content: string }[];
  signal?: AbortSignal;
  onTextDelta?: (delta: string) => void;
}): Promise<{
  text: string;
  sources: NormalizedSearchHit[];
}> {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set");
  }
  if (!model) {
    throw new Error("OPENAI_MODEL is not set");
  }

  const client = new OpenAI({ apiKey });

  const modelInput = buildModelInput(input.userMessage, input.history);
  const maxOutputTokens = parseMaxOutputTokens();

  const requestOpts = input.signal ? { signal: input.signal } : undefined;
  const collectedSources: NormalizedSearchHit[] = [];

  let response = await streamResponseRound(
    client,
    {
      model,
      instructions: SYSTEM_INSTRUCTIONS,
      tools: TOOLS,
      input: modelInput,
      max_output_tokens: maxOutputTokens,
    },
    requestOpts,
    input.onTextDelta,
  );

  let rounds = 0;
  while (rounds < MAX_TOOL_ROUNDS) {
    assertResponseHealthy(response);

    const calls = response.output.filter(isFunctionToolCall);
    if (calls.length === 0) {
      return { text: response.output_text ?? "", sources: collectedSources };
    }

    const toolOutputs: ResponseInput = await Promise.all(
      calls.map((c) => toolOutputForCall(c, collectedSources)),
    );

    response = await streamResponseRound(
      client,
      {
        model,
        instructions: SYSTEM_INSTRUCTIONS,
        tools: TOOLS,
        input: toolOutputs,
        previous_response_id: response.id,
        max_output_tokens: maxOutputTokens,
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
    sources: collectedSources,
  };
}
