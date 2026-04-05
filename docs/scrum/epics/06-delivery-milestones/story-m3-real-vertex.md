# E06-M3 — マイルストーン3: 本物の Vertex AI Search

## エピック

[E06 — 段階的マイルストーン](./epic.md)

## 実装状況（コード照合）

本番相当パスは **実装済み**（[`auth.ts`](../../../../src/vertex-ai/auth.ts) → [`search.ts`](../../../../src/vertex-ai/search.ts) の REST `:search` → [`NormalizedSearchHit`](../../../../src/vertex-ai/types.ts) → [`run-agent.ts`](../../../../src/agent/run-agent.ts) の tool 出力）。**実際に E2E で通るか**は `GOOGLE_*` / `VERTEX_*` / ADC とエンジン設定に依存（ローカル検証は環境ごと）。

[E06-M2](./story-m2-dummy-vertex-tool.md) のダミー分岐は**採用しない**ため、**常に実検索を試みる**（env 不備は `searchSupportDocs` が throw → run-agent が `search_failed` をツール結果で返す）。

## ストーリー（検証）

**Google トークン取得** → **Discovery Engine を叩く** → **結果整形** → モデルが根拠に回答する、までが本番相当パスで動く。

## 受け入れ基準

- [x] 実検索が走る（ダミー経路なし。**env と権限が揃った環境**で Discovery Engine を呼ぶ）。
- [x] 正規化結果（title / url / snippet / score 任意）が LLM に渡る（tool 出力は `JSON.stringify({ hits })`）。
- [x] GCP 権限・エンジン ID 不備時は **制御された失敗**（例外は catch し、モデルへ `search_failed` を返す。詳細はサーバログ。E06-M5 と整合）。

## タスク

- [x] E04-S01: トークン取得（[`getAccessToken`](../../../../src/vertex-ai/auth.ts) 実装済み。実機は ADC 依存）。
- [x] E04-S02: REST で検索（[`search.ts`](../../../../src/vertex-ai/search.ts)）。
- [x] E05: 実 `vertex_search` パスで E2E が通る（実装済み。疎通は環境依存）。
- [x] 検索 0 件は **正常系**としてモデルへ渡る（空配列 `hits: []`。`AGENTS.md` と整合）。

## 技術メモ

- 初期方針は **REST で構造を見える化**。SDK 利用はインフラ都合で可。
