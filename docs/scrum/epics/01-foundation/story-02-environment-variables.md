# E01-S02 — 環境変数の分割（.env.local）

## エピック

[E01 — ディレクトリ scaffold と環境設定](./epic.md)

## ストーリー（ユーザー価値）

ローカルおよびデプロイ先で **シークレットと設定をコードから分離**し、OpenAI と GCP 認証を切り替え可能にする。

## 受け入れ基準

- [ ] `.env.local`（または `.env.local.example`）に **最低限**のキーが文書化されている。
- [ ] 本番では別手段（シークレットマネージャ等）に載せ替え可能とコメントまたは `project-overview` で言及済み。
- [ ] 絶対パスの `GOOGLE_APPLICATION_CREDENTIALS` の注意が書かれている。

## `.env.local` に置く項目（例）

```env
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5.4

GOOGLE_CLOUD_PROJECT=your-gcp-project-id
GOOGLE_CLOUD_LOCATION=global
VERTEX_ENGINE_ID=your-engine-id

# ローカル: service account JSON の絶対パス
GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/service-account.json
```

## タスク

- [ ] `.env.local` を作成（各自ローカル。コミットしない）。
- [ ] リポジトリにコミットするなら **`.env.local.example`** のみ（値はダミーまたは空）。
- [ ] `OPENAI_API_KEY` — OpenAI 利用に必須。
- [ ] `OPENAI_MODEL` — 使用モデル ID。
- [ ] `GOOGLE_CLOUD_PROJECT` / `GOOGLE_CLOUD_LOCATION` / `VERTEX_ENGINE_ID` — Discovery Engine / Vertex AI Search 向け。
- [ ] `GOOGLE_APPLICATION_CREDENTIALS` — ローカル SA JSON。デプロイ時は Workload Identity 等に移行可能と記載。
- [ ] REST 呼び出しは **Discovery Engine API** を使う前提を README または E04 に記載。

## 技術メモ

- Google は環境に応じた認証手段を案内している。最初の scaffold は **service account** で十分。
