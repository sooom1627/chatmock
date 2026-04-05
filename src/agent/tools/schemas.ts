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
    "伊勢丹新宿店で現在開催中のイベント・催事の一覧を取得する。開催フロア・期間・タイトルを含む。イベントの有無・フロア・日程を答える場合は必ずこのツールを使う。絞り込みは query にキーワードを渡す（表記揺れはサーバ側で緩く正規化して部分一致）。開催中の全件が欲しいときは query に空文字列 \"\" を渡す（strict スキーマの都合で省略不可）。",
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      query: {
        type: "string",
        description:
          "タイトル・フロア・説明に対するざっくりしたキーワード（日本語）。開催中の一覧をすべて返させるときは空文字列 \"\"",
      },
    },
    required: ["query"],
  },
};

export const FETCH_PAGE_SCHEMA: FunctionTool = {
  type: "function",
  name: FETCH_PAGE_TOOL_NAME,
  strict: true,
  description:
    "指定された URL のページ本文を取得して内容を確認する。vertex_search の結果で得た URL の詳細を確認したい場合や、特定の公式ページの内容を読み込む必要がある場合に使用する。許可ドメイン: isetan.mistore.jp, www.mistore.jp, mi-journey.jp のみ。",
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
    "伊勢丹新宿店の店頭取り扱いブランドについて、フロア・売場（オカイバ）・カテゴリ・直通電話（ある場合）・館・階に対応した公式フロアガイド URL（floorGuideUrl）と表記（floorGuideTitle）を参照する。ブランド名は CSV に近い表記（和文・英字・カタカナなど）で渡す。0件や候補が広すぎるときは表記を変えて再呼び出しする。",
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      query: {
        type: "string",
        description:
          "照会するブランド名。ユーザーの言い回しをそのまま使わず、公式に近い短い名称（例: プラダ / PRADA）に寄せる",
      },
    },
    required: ["query"],
  },
};
