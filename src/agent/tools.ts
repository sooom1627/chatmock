import "server-only";

export const VERTEX_SEARCH_TOOL_NAME = "vertex_search" as const;

export const TOOLS = [
  {
    type: "function" as const,
    name: VERTEX_SEARCH_TOOL_NAME,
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
] as const;
