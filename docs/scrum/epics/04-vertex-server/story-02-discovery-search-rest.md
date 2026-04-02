# E04-S02 — Discovery Engine 検索と結果正規化

## エピック

[E04 — Vertex AI Search](./epic.md)

## ストーリー（ユーザー価値）

`vertex_search` 実装が **実 API（または契約と同一のダミー）**から検索し、エージェントに渡せる **title / url / snippet / score** 配列を返す。

## 受け入れ基準

- [ ] `src/vertex-ai/search.ts` が `auth.ts` のトークンで Discovery Engine **検索系**エンドポイントを呼ぶ（REST 推奨の初期方針）。
- [ ] `src/vertex-ai/types.ts` に正規化後の型がある。
- [ ] 長大レスポンスは **上位件数**に切り詰め、HTML ノイズ除去方針がコメントまたは `AGENTS.md` と整合。

## タスク

- [ ] 環境変数 `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `VERTEX_ENGINE_ID` から **リソースパス**または URL を組み立てる。
- [ ] `POST`（または公式ドキュメントに従う HTTP メソッド）で検索リクエストを送る。
- [ ] レスポンスを `NormalizedHit[]` 等にマッピング。
- [ ] 0 件は **例外にしない**（空配列で返す。E06 と整合）。

## 技術メモ

- Google は Discovery Engine API の REST 参照を公開している。公式の **client libraries** へ寄せる場合は本ストーリーの「正規化インターフェース」を維持する。
