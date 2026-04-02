# E03-S01 — Customer Service 相当の system instructions

## エピック

[E03 — エージェント定義](./epic.md)

## ストーリー（ユーザー価値）

モデルが **カスタマーサポート役**として一貫し、**ツール利用条件**（いつ `vertex_search` するか）と **捏造禁止**がプロンプトレベルで固定される。

## 受け入れ基準

- [ ] `src/agent/instructions.ts` に `SYSTEM_INSTRUCTIONS`（または同等）が export されている。
- [ ] 次が明示されている: 簡潔回答、`vertex_search` の利用条件、政策・URL・捏造禁止、検索が無力なら検証できなかった旨、引用時は URL。
- [ ] 「完璧な文案」とより **ツール発火条件の明確さ**を優先したドラフトである。

## タスク

- [ ] `export const SYSTEM_INSTRUCTIONS = \`...\`` を追加（改行含むテンプレート文字列）。
- [ ] 本文は以下の意図を含む（文言は調整可）。

```text
You are a customer support agent.
Behavior:
- Answer directly and concisely.
- Use the vertex_search tool when the question depends on support articles, policies, or product documentation.
- Do not fabricate policies, URLs, or facts.
- If search returns nothing useful, say that you could not verify the answer.
- When using search results, cite the returned URL(s).
```

- [ ] OpenAI Responses API 呼び出し側で本定数を参照する（E05）。

## 技術メモ

- Agent Builder の Customer Service テンプレは **参考**。hosted ワークフローは採用しない（`project-overview.md`）。
