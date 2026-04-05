import "server-only";

import type { FunctionTool } from "openai/resources/responses/responses";

import {
  VERTEX_SEARCH_TOOL_NAME,
  VERTEX_SEARCH_SCHEMA,
  MISTORE_EVENTS_TOOL_NAME,
  MISTORE_EVENTS_SCHEMA,
  FETCH_PAGE_TOOL_NAME,
  FETCH_PAGE_SCHEMA,
  SHINJUKU_BRAND_TOOL_NAME,
  SHINJUKU_BRAND_SCHEMA,
} from "./schemas";
import { createRegistry } from "./registry";
import { vertexSearchHandler } from "./vertex-search";
import { mistoreEventsHandler } from "./mistore-events";
import { fetchPageHandler } from "./fetch-page";
import { shinjukuBrandHandler } from "./shinjuku-brand";

export {
  VERTEX_SEARCH_TOOL_NAME,
  MISTORE_EVENTS_TOOL_NAME,
  FETCH_PAGE_TOOL_NAME,
  SHINJUKU_BRAND_TOOL_NAME,
} from "./schemas";
export type { ToolRegistry, ToolContext, ToolHandler } from "./registry";
export { executeToolCall } from "./registry";

/**
 * OpenAI Responses API に渡すツールスキーマ一覧。
 * mistore_events / shinjuku_brand を先に並べ、専用ツールが vertex_search より先に
 * 列挙されるようにしている（モデルの選択バイアス軽減のため）。
 */
export const TOOL_SCHEMAS: FunctionTool[] = [
  MISTORE_EVENTS_SCHEMA,
  SHINJUKU_BRAND_SCHEMA,
  VERTEX_SEARCH_SCHEMA,
  FETCH_PAGE_SCHEMA,
];

/**
 * 有効ツール名リストでスキーマを絞り込む。
 * `enabledTools` が undefined または空の場合は全スキーマを返す。
 */
export function filterToolSchemas(
  schemas: FunctionTool[],
  enabledTools?: string[],
): FunctionTool[] {
  if (!enabledTools || enabledTools.length === 0) {
    return schemas;
  }
  return schemas.filter((s) => enabledTools.includes(s.name));
}

/** デフォルトのツールレジストリ（name → handler の Map）を生成する。 */
export function createDefaultRegistry() {
  return createRegistry([
    [VERTEX_SEARCH_TOOL_NAME, vertexSearchHandler],
    [MISTORE_EVENTS_TOOL_NAME, mistoreEventsHandler],
    [FETCH_PAGE_TOOL_NAME, fetchPageHandler],
    [SHINJUKU_BRAND_TOOL_NAME, shinjukuBrandHandler],
  ]);
}
