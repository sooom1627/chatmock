# E04 — Vertex AI Search（サーバ utility に閉じる）

## ゴール

`src/vertex-ai/` に **認証**と**検索**を閉じ込め、Route Handler からは **正規化済み結果**だけを受け取る（実際の呼び出しは `src/agent` 経由）。

## 垂直スライス

「サーバが GCP としてトークンを取り、Discovery Engine を叩き、エージェント向け载荷に整形する」までが本エピックの塊。

## 実装方針（当初）

- **REST を直接叩く**と構造が見えやすい（公式は REST と client libraries の両方を案内）。
- トークン取得 → 検索 API → **title / url / snippet / score** に正規化 → agent へ返す。

※ リポジトリに `@google-cloud/discoveryengine` が既にある場合は、**段階的に SDK へ寄せる**判断可（本エピックの受け入れは「正規化された戻り値」が同一であること）。

## ストーリー

| ID | ファイル | 概要 |
|----|----------|------|
| E04-S01 | [`story-01-google-auth.md`](./story-01-google-auth.md) | `auth.ts` |
| E04-S02 | [`story-02-discovery-search-rest.md`](./story-02-discovery-search-rest.md) | `search.ts` / `types.ts` |

## スコープ外

- 別ホストの中継サービス（`AGENTS.md` 不変条件）。
