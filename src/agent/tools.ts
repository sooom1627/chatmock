import "server-only";

import type { FunctionTool } from "openai/resources/responses/responses";

export const VERTEX_SEARCH_TOOL_NAME = "vertex_search" as const;

/** OpenAI Responses API (`responses.create` の `tools`) 向けの定義（1 本のみ）。 */
export const TOOLS: FunctionTool[] = [
  {
    type: "function",
    name: VERTEX_SEARCH_TOOL_NAME,
    strict: true,
    description:
      "Search support documentation and approved websites using Vertex AI Search.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", description: "Search query" },
        top_k: { type: "integer", minimum: 1, maximum: 10 },
      },
      required: ["query"],
    },
  },
];
