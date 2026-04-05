# E05-S01 — Responses API と tool ループ

## エピック

[E05 — `/api/chat` オーケストレーション](./epic.md)

## ストーリー（ユーザー価値）

1 リクエストに対し、サーバが **OpenAI Responses API** を呼び、**tool call があれば `vertex_search` を実行**し、**ツール結果を再投入**して得た **最終テキスト**をクライアントに返す。

## 受け入れ基準

- [x] `route.ts` は入力パース、ステータスコード、`run-agent` 呼び出し、レスポンス返却に主眼を置く（ビジネスロジックは `src/agent`）。
- [x] `run-agent.ts` が **1 往復またはループ**で tool を処理し、モデル出力とツール結果を **Responses API の流儀**に沿って関連付ける。
- [x] tool 名 `vertex_search` が `src/vertex-ai/search.ts` の `searchSupportDocs` にディスパッチされる。

## タスク

- [x] リクエストボディからユーザーメッセージ文字列を取得（スキーマは E02 と合意）。
- [x] `SYSTEM_INSTRUCTIONS`（E03）と `TOOLS`（E03）を Responses API に渡す。
- [x] モデルが `vertex_search` を返したら `searchSupportDocs({ query, topK? })` を実行（取得件数の既定は Vertex 層。ツールは `strict: true` のため `parameters` は `query` のみ）。
- [x] ツール出力を **再投入**し、最終アシスタントメッセージを確定。
- [x] HTTP 応答でクライアントが表示できる形にシリアライズ（当初は JSON `reply` + `post-chat`。**E06-M5 以降**は UI メッセージ SSE + `useChat` の `messages` 本文に移行済み）。

## 技術メモ

- Function calling は **モデル出力とツール結果の往復**が概念の中心。Responses API の案内に従う。
- エラー時の振る舞いは E06-M5 と `AGENTS.md` の表に合わせる。
- OpenAI の function `strict: true` では `properties` の全キーを `required` に含める必要があるため、任意の `top_k` はツールスキーマから外し、サーバ側既定を使う。
