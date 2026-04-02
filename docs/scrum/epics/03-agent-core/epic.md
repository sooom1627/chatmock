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

## スコープ外

- `site_scope` 等の追加パラメータ（最初は `query` と任意 `top_k` のみで可）。
- 複数ツール本番運用。
