# E02 — 最低限チャット UI

## ゴール

**凝った UI なし**で、1 問 1 答がブラウザから `/api/chat` へ届き、応答が表示されることを確認する。

## 垂直スライス

「ユーザーが入力して応答を見る」までが **最小の縦切り**。最初は **ストリーミングなし**。

## ストーリー

| ID | ファイル | 概要 |
|----|----------|------|
| E02-S01 | [`story-01-non-streaming-chat-shell.md`](./story-01-non-streaming-chat-shell.md) | メッセージ一覧・入力・POST・表示 |

## スコープ外

- SSE / `useChat` は **E06-M5** で `src/features/support-chat` と `/api/chat` に導入済み（本エピック当初は非ストリーミングスコープ）。
