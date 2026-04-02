import "server-only";

import OpenAI from "openai";

import { TOOLS } from "./tools";

/**
 * OpenAI Responses API の一次呼び出し。`tools` に `vertex_search` を渡す。
 * tool ループ・再投入は E05 で実装する。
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
  const response = await client.responses.create({
    model,
    input: input.userMessage,
    tools: TOOLS,
  });

  return { text: response.output_text };
}
