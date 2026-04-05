import "server-only";

import type {
  ResponseFunctionToolCall,
  ResponseInput,
} from "openai/resources/responses/responses";

import type { NormalizedSearchHit } from "@/vertex-ai/types";
import type { SearchVarianceFlags } from "@/shared/types/search-variance";

/** ツール実行時に共有されるコンテキスト。 */
export type ToolContext = {
  collectedSources: NormalizedSearchHit[];
  searchVariance: SearchVarianceFlags;
};

/** ツールハンドラの共通シグネチャ。 */
export type ToolHandler = (
  call: ResponseFunctionToolCall,
  context: ToolContext,
) => Promise<ResponseInput[number]>;

export type ToolRegistry = ReadonlyMap<string, ToolHandler>;

export function createRegistry(entries: [string, ToolHandler][]): ToolRegistry {
  return new Map(entries);
}

/**
 * レジストリからツールを引いて実行する。
 * 未登録のツール名の場合は `unknown_tool` エラーを返す（ループは止めない）。
 */
export async function executeToolCall(
  registry: ToolRegistry,
  call: ResponseFunctionToolCall,
  context: ToolContext,
): Promise<ResponseInput[number]> {
  const handler = registry.get(call.name);
  if (handler) {
    return handler(call, context);
  }
  console.error("[tools/registry] Unknown tool", call.name);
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
