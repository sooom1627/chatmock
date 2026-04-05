# E04-S02 — Discovery Engine 検索と結果正規化

## エピック

[E04 — Vertex AI Search](./epic.md)

## ストーリー（ユーザー価値）

`vertex_search` 実装が **Discovery Engine 実 API** から検索し、エージェントに渡せる **title / url / snippet / score** 配列を返す（検索層のダミー分岐は採用しない。E06-M2 参照）。

## 受け入れ基準

- [x] `src/vertex-ai/search.ts` が `auth.ts` のトークンで Discovery Engine **検索系**エンドポイントを呼ぶ（REST 推奨の初期方針）。
- [x] `src/vertex-ai/types.ts` に正規化後の型がある。
- [x] 長大レスポンスは **上位件数**に切り詰め、HTML ノイズ除去方針がコメントまたは `AGENTS.md` と整合。

## タスク

- [x] 環境変数 `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `VERTEX_ENGINE_ID` から **リソースパス**または URL を組み立てる。
- [x] `POST`（または公式ドキュメントに従う HTTP メソッド）で検索リクエストを送る。
- [x] レスポンスを `NormalizedSearchHit[]` にマッピング。
- [x] 0 件は **例外にしない**（空配列で返す。E06 と整合）。

## 実装メモ

- 実装: [`src/vertex-ai/search.ts`](../../../../src/vertex-ai/search.ts)（v1 `…/servingConfigs/{id}:search`、既定 serving ID はコード定数 `default_search`）。型: [`types.ts`](../../../../src/vertex-ai/types.ts) の `NormalizedSearchHit`。
- **engines** パス前提。dataStores のみの serving リソース名の場合は URL 組み立てを差し替える必要あり（ファイル内コメント参照）。

## 動作確認（ローカル）

E04-S01 と同様、`server-only` 解決のため `NODE_OPTIONS='--conditions=react-server'` を付与する。`.env.local` をシェルで読み込んだうえで例:

```bash
set -a && [ -f .env.local ] && . ./.env.local && set +a
NODE_OPTIONS='--conditions=react-server' pnpm dlx tsx -e "
import { searchSupportDocs } from './src/vertex-ai/search.ts';
searchSupportDocs({ query: 'test', topK: 2 }).then(console.log).catch(console.error);
"
```

## 技術メモ

- Google は Discovery Engine API の REST 参照を公開している。公式の **client libraries** へ寄せる場合は本ストーリーの「正規化インターフェース」を維持する。
