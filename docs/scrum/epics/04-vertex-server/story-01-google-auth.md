# E04-S01 — Google 認証（アクセストークン）

## エピック

[E04 — Vertex AI Search](./epic.md)

## ストーリー（契約）

`src/vertex-ai/auth.ts` が **再利用可能な形**で Google **access token** を返し、`search.ts` から呼べる。

## 受け入れ基準

- [x] ローカル: service account JSON + `GOOGLE_APPLICATION_CREDENTIALS` でトークン取得できる。
- [x] 失敗時は呼び出し元がログ可能なエラーになる（ユーザーへの文言は E06）。
- [x] デプロイ後は Workload Identity 等へ移行可能な **抽象**（関数 1 本に集約）。

## タスク

- [x] `google-auth-library`（または公式推奨の同等手段）でトークン取得。
- [x] Discovery Engine API 用の **scope** をコードまたは定数で明示。
- [x] トークンキャッシュの要否をコメントで記載（最初は毎回取得でも可）。

## 実装メモ

- 実装場所: [`src/vertex-ai/auth.ts`](../../../../src/vertex-ai/auth.ts) の `getAccessToken`。`GoogleAuth` + ADC、スコープは `@google-cloud/discoveryengine` と同様に `https://www.googleapis.com/auth/cloud-platform`。
- CLI での動作確認（`server-only` 解決のため `react-server` 条件が必要）:  
  `CR=$(node --env-file=.env.local -e "process.stdout.write(process.env.GOOGLE_APPLICATION_CREDENTIALS||'')")` のあと  
  `GOOGLE_APPLICATION_CREDENTIALS="$CR" NODE_OPTIONS='--conditions=react-server' pnpm dlx tsx -e "import { getAccessToken } from './src/vertex-ai/auth.ts'; getAccessToken().then(t => console.log('prefix', t.slice(0,12)))"`  
  （トークン全文はログに出さないこと）

## 技術メモ

- Google は Vertex / GCP 向けに環境別の認証手段を案内している。scaffold 段階は **service account で十分**。
