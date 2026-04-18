import "server-only";

import type { FunctionTool } from "openai/resources/responses/responses";

export const VERTEX_SEARCH_TOOL_NAME = "vertex_search" as const;
export const MISTORE_EVENTS_TOOL_NAME = "mistore_events" as const;
export const FETCH_PAGE_TOOL_NAME = "fetch_page" as const;
export const SHINJUKU_BRAND_TOOL_NAME = "shinjuku_brand" as const;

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
    "伊勢丹新宿店で現在開催中のイベント・催事の一覧を取得する。開催フロア・期間・タイトルを含む。イベントの有無・フロア・日程を答える場合は必ずこのツールを使う。絞り込みは queries にキーワードを並べる。複数要素は OR（いずれかに部分一致すればヒット）。表記揺れや英日併記はモデル側で別表記を複数要素として渡すこと（例: [\"アートサファリ\", \"Art Safari\"]）。開催中のすべてが欲しいときは queries に空配列 [] を渡す。",
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      queries: {
        type: "array",
        description:
          "絞り込み語句（短いキーワード）。複数は OR。和名・英字・カタカナなど催事名に想定される表記を併記する。全件は []",
        items: { type: "string" },
        minItems: 0,
        maxItems: 16,
      },
    },
    required: ["queries"],
  },
};

export const FETCH_PAGE_SCHEMA: FunctionTool = {
  type: "function",
  name: FETCH_PAGE_TOOL_NAME,
  strict: true,
  description:
    "指定された URL のページ本文を取得して内容を確認する。vertex_search の結果で得た URL の詳細を確認したい場合や、特定の公式ページの内容を読み込む必要がある場合に使用する。許可ドメイン: isetan.mistore.jp, www.isetan.mistore.jp, www.mistore.jp, mistore.jp, cp.mistore.jp, mi-journey.jp のみ。",
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      url: {
        type: "string",
        description: "取得するページの URL（https://... 形式）",
      },
    },
    required: ["url"],
  },
};

export const SHINJUKU_BRAND_SCHEMA: FunctionTool = {
  type: "function",
  name: SHINJUKU_BRAND_TOOL_NAME,
  strict: true,
  description:
    "伊勢丹新宿店の店頭取り扱いブランドについて、フロア・売場（オカイバ）・カテゴリ・直通電話（ある場合）・館・階に対応した公式フロアガイド URL（floorGuideUrl）と表記（floorGuideTitle）を参照する。queries に和名・英字・カタカナなど想定表記を複数要素で渡すと OR でヒットしやすい（例: [\"グッチ\", \"GUCCI\"]）。0件や候補が広すぎるときは表記を変えて再呼び出しする。",
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      queries: {
        type: "array",
        description:
          "照会するブランド名の候補（短い語）。複数は OR。ユーザーの言い回しをそのままにせず公式に近い名称を並べる（例: [\"プラダ\", \"PRADA\"]）",
        items: { type: "string" },
        minItems: 1,
        maxItems: 16,
      },
    },
    required: ["queries"],
  },
};
