import "server-only";

import type { FunctionTool } from "openai/resources/responses/responses";

export const VERTEX_SEARCH_TOOL_NAME = "vertex_search" as const;
export const MISTORE_EVENTS_TOOL_NAME = "mistore_events" as const;

/** OpenAI Responses API (`responses.create` の `tools`) 向けの定義。 */
export const VERTEX_SEARCH_SCHEMA: FunctionTool = {
  type: "function",
  name: VERTEX_SEARCH_TOOL_NAME,
  strict: true,
  description:
    "伊勢丹新宿店の公式ドキュメント（営業時間、フロアガイド、ショップ・ブランド情報、サービス案内、催事情報など）を検索する。事実確認が必要な質問で使用する。",
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      query: {
        type: "string",
        description:
          "ユーザーの質問から検索に適したキーワード・短文に再構成した検索クエリ（日本語）",
      },
    },
    required: ["query"],
  },
};

export const MISTORE_EVENTS_SCHEMA: FunctionTool = {
  type: "function",
  name: MISTORE_EVENTS_TOOL_NAME,
  strict: true,
  description:
    "伊勢丹新宿店で現在開催中のイベント・催事の一覧を取得する。開催フロア・期間・タイトルを含む。イベントの有無・フロア・日程を答える場合は必ずこのツールを使う。",
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {},
    required: [],
  },
};
