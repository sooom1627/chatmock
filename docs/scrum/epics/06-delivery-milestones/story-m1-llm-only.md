# E06-M1 — マイルストーン1: LLM のみで返答

## エピック

[E06 — 段階的マイルストーン](./epic.md)

## ストーリー（検証）

`/api/chat` に文字列を送ると OpenAI から**普通のテキスト応答**が返る（**tool 実行なし**で完結する会話パスが取れること。実装は後続の実 Vertex / tool ループ整合のため tool 定義は常に渡す）。

## 受け入れ基準

- [x] UI または `curl`/REST クライアントから 1 問送信できる。
- [x] レスポンスにアシスタントの本文が含まれる。
- [x] tool 定義を渡さない、**または**モデルが tool を呼ばない構成でよい → 現状は後者（[`run-agent.ts`](../../../../src/agent/run-agent.ts) は `TOOLS` を渡すが、単純な質問では `vertex_search` なしで終了しうる）。

## タスク

- [x] E01: ルートとプレースホルダーが存在。
- [x] E01-S02: `.env.local` に `OPENAI_API_KEY` / `OPENAI_MODEL`。
- [x] E02: 最小 UI で POST 可能。
- [x] E03-S01: `SYSTEM_INSTRUCTIONS` を載せる（ツール誘導は後で効く）。
- [x] E05: Responses API で **tool 非実行時は 1 往復**でテキストが得られる（tool ループは [E06-M3](./story-m3-real-vertex.md) で検証）。

## 技術メモ

- **最初は streaming なし**でよい（E02 と一致）。
- **実装メモ**: `instructions` は [`run-agent.ts`](../../../../src/agent/run-agent.ts) の `responses.create` に接続済み（E03-S01 / E05）。
