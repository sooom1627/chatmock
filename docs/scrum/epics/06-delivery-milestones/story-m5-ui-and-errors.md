# E06-M5 — マイルストーン5: UI とエラーハンドリングの仕上げ

## エピック

[E06 — 段階的マイルストーン](./epic.md)

## ストーリー（ユーザー価値）

ユーザーが **loading**・**timeout**・**tool error**・**検索 0 件**を破綻なく体験し、文言は `project-overview.md` / `AGENTS.md` と整合する。

## 受け入れ基準

- [x] loading: 送信中に二重送信を防ぐ or 明確な待機表示。
- [x] timeout: 一定時間超過でユーザー向けメッセージ（技術詳細を出しすぎない）。
- [x] tool error: 検索不能を伝え、サーバはログに詳細。
- [x] 検索 0 件: 正常系。「該当情報を確認できなかった」等。

## タスク

- [x] UI: `ChatInput` / `MessageList` でエラー・空結果の表示パターンを決める。
- [x] API: OpenAI 失敗時は汎用エラー、スタックを UI に出さない。
- [x] Vertex 失敗と 0 件を **区別**してモデルまたはサーバメッセージに反映。
- [x] （任意）この段階で **SSE + `useChat` へ移行**し、`AGENTS.md` の SSE 必須と完全整合。

## 技術メモ

- 長い検索結果は **上位のみ**モデルへ（E04・`AGENTS.md`）。

## 実装メモ（ソース正）

| 領域 | 主なファイル |
|------|----------------|
| API（UI メッセージ SSE） | `src/app/api/chat/route.ts`、`parse-ui-messages.ts` |
| エージェント | `src/agent/run-agent.ts`（`signal`）、`instructions.ts`（0件 / `search_failed` の日本語方針） |
| UI | `src/features/support-chat/components/ChatWindow.tsx`（`useChat`・timeout・エラー正規化）、`MessageList.tsx`、`ChatInput.tsx` |
| 環境変数 | `.env.local.example`（`CHAT_*_TIMEOUT_MS`、`NEXT_PUBLIC_CHAT_CLIENT_TIMEOUT_MS`） |

**ワイヤ**: `POST /api/chat` の本文は `useChat` 既定形（`messages` 等）。応答は `createUIMessageStreamResponse`（**トークン単位の LLM ストリームは未対応**で、`runAgent` 完了後に 1 ブロックで `text-delta` を送出）。
