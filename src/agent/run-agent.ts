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

const MAX_TOOL_ROUNDS = 8;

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

async function toolOutputForCall(
  call: ResponseFunctionToolCall,
): Promise<ResponseInput[number]> {
  if (call.name === VERTEX_SEARCH_TOOL_NAME) {
    return runVertexSearchOutput(call);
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
 * OpenAI Responses API + `vertex_search` の tool ループ。最終テキストを返す。
 */
export async function runAgent(input: { userMessage: string }): Promise<{
  text: string;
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

  let response = await client.responses.create({
    model,
    instructions: SYSTEM_INSTRUCTIONS,
    tools: TOOLS,
    input: input.userMessage,
  });

  let rounds = 0;
  while (rounds < MAX_TOOL_ROUNDS) {
    assertResponseHealthy(response);

    const calls = response.output.filter(isFunctionToolCall);
    if (calls.length === 0) {
      return { text: response.output_text ?? "" };
    }

    const toolOutputs: ResponseInput = await Promise.all(
      calls.map((c) => toolOutputForCall(c)),
    );

    response = await client.responses.create({
      model,
      previous_response_id: response.id,
      instructions: SYSTEM_INSTRUCTIONS,
      tools: TOOLS,
      input: toolOutputs,
    });
    rounds += 1;
  }

  assertResponseHealthy(response);
  console.error("[run-agent] Max tool rounds exceeded");
  return {
    text:
      response.output_text?.trim() ||
      "処理が長くなりすぎたため、回答を完了できませんでした。",
  };
}
