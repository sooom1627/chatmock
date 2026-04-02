# E03-S02 — `vertex_search` ツール定義（1 個だけ）

## エピック

[E03 — エージェント定義](./epic.md)

## ストーリー（契約）

**単一の function tool** として `vertex_search` が定義され、OpenAI の function calling と接続できる JSON schema になっている。

## 受け入れ基準

- [ ] `lib/agent/tools.ts` にツール定義が集約されている。
- [ ] `vertex_search` のみ（追加ツールなし）。
- [ ] パラメータ: `query` 必須、`top_k` 任意（1〜10）、`additionalProperties: false`。

## タスク

- [ ] `TOOLS` 配列（または AI SDK / OpenAI 形式への変換関数）を実装。
- [ ] 以下の意図を満たす schema をコード化。

```ts
// 意図（型・export 名は実装に合わせる）
// name: vertex_search
// description: Search support documentation and approved websites using Vertex AI Search.
// parameters: { query: string, top_k?: integer 1-10 }
```

- [ ] E05 の Responses API 呼び出しにツールリストを渡す。

## 技術メモ

- 最初の目的は **正しく発火し結果を返すこと**。`site_scope` 等は後回しでよい。
