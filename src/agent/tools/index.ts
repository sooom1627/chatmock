import "server-only";

import type { FunctionTool } from "openai/resources/responses/responses";

import {
  VERTEX_SEARCH_TOOL_NAME,
  VERTEX_SEARCH_SCHEMA,
  MISTORE_EVENTS_TOOL_NAME,
  MISTORE_EVENTS_SCHEMA,
  WEB_SEARCH_TOOL_NAME,
  WEB_SEARCH_SCHEMA,
} from "./schemas";
import { createRegistry } from "./registry";
import { vertexSearchHandler } from "./vertex-search";
import { mistoreEventsHandler } from "./mistore-events";
import { webSearchHandler } from "./web-search";

export { VERTEX_SEARCH_TOOL_NAME, MISTORE_EVENTS_TOOL_NAME, WEB_SEARCH_TOOL_NAME } from "./schemas";
export type { ToolRegistry, ToolContext, ToolHandler } from "./registry";
export { executeToolCall } from "./registry";

/** OpenAI Responses API に渡すツールスキーマ一覧。 */
export const TOOL_SCHEMAS: FunctionTool[] = [
  VERTEX_SEARCH_SCHEMA,
  MISTORE_EVENTS_SCHEMA,
  WEB_SEARCH_SCHEMA,
];

/** デフォルトのツールレジストリ（name → handler の Map）を生成する。 */
export function createDefaultRegistry() {
  return createRegistry([
    [VERTEX_SEARCH_TOOL_NAME, vertexSearchHandler],
    [MISTORE_EVENTS_TOOL_NAME, mistoreEventsHandler],
    [WEB_SEARCH_TOOL_NAME, webSearchHandler],
  ]);
}
