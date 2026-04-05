# E05 — `/api/chat` オーケストレーション

## ゴール

`src/app/api/chat/route.ts` が **問い合わせ受付 → OpenAI Responses API → tool 実行 → 再投入 → 最終テキスト返却** の責務だけを持ち、肥大化した処理は `src/agent/run-agent.ts` に委譲する。

## 垂直スライス

「ブラウザが送った一文が、ツール経由も含めて **最終回答テキスト**として返る」E2〜E4 を **API 一箇所で結線**する。

## ストーリー

| ID | ファイル | 概要 | 状態 |
|----|----------|------|------|
| E05-S01 | [`story-01-responses-api-loop.md`](./story-01-responses-api-loop.md) | Route + `run-agent` | 完了 |

## スコープ外

- 会話履歴の永続化（E06-M4）。
- 本格的な SSE ストリーム（段階導入。初期は JSON テキスト応答でよい、E02 と整合）。
