# E03 — エージェント定義（instructions / 単一ツール）

## ゴール

Customer Service テンプレート相当の **system 指示**と、`vertex_search` **1 本だけ**のツール定義をコードに固定する。function calling はモデルが外部系にアクセスする標準手段として位置づける。

## 垂直スライス

このエピック単体ではエンドユーザー価値は `/api/chat`（E05）と組み合わせて初めて完結する。E03 は **契約（プロンプト・ツール schema）の凍結**。

## ストーリー

| ID | ファイル | 概要 |
|----|----------|------|
| E03-S01 | [`story-01-system-instructions.md`](./story-01-system-instructions.md) | `instructions.ts` |
| E03-S02 | [`story-02-vertex-single-tool.md`](./story-02-vertex-single-tool.md) | `tools.ts` |

## 実装状況

| ストーリー | 状態 | メモ |
|------------|------|------|
| E03-S01 | プロンプト契約まで完了 | `instructions.ts` の `SYSTEM_INSTRUCTIONS` は実装済み。Responses API の `instructions` への接続は E05（[`story-01`](./story-01-system-instructions.md) の未チェックタスク）。 |
| E03-S02 | 完了 | `tools.ts` の `TOOLS` と [`run-agent.ts`](../../../../src/agent/run-agent.ts) への `tools` 渡しまで実装済み。 |

## スコープ外

- `site_scope` 等の追加パラメータ（最初は `query` と任意 `top_k` のみで可）。
- 複数ツール本番運用。
