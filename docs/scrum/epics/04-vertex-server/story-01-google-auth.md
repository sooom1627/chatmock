# E04-S01 — Google 認証（アクセストークン）

## エピック

[E04 — Vertex AI Search](./epic.md)

## ストーリー（契約）

`src/vertex-ai/auth.ts` が **再利用可能な形**で Google **access token** を返し、`search.ts` から呼べる。

## 受け入れ基準

- [ ] ローカル: service account JSON + `GOOGLE_APPLICATION_CREDENTIALS` でトークン取得できる。
- [ ] 失敗時は呼び出し元がログ可能なエラーになる（ユーザーへの文言は E06）。
- [ ] デプロイ後は Workload Identity 等へ移行可能な **抽象**（関数 1 本に集約）。

## タスク

- [ ] `google-auth-library`（または公式推奨の同等手段）でトークン取得。
- [ ] Discovery Engine API 用の **scope** をコードまたは定数で明示。
- [ ] トークンキャッシュの要否をコメントで記載（最初は毎回取得でも可）。

## 技術メモ

- Google は Vertex / GCP 向けに環境別の認証手段を案内している。scaffold 段階は **service account で十分**。
