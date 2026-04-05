# E06-M4 — マイルストーン4: 会話履歴（直近数ターン）

## エピック

[E06 — 段階的マイルストーン](./epic.md)

## ストーリー（ユーザー価値）

**直近 N ターン**の user/assistant メッセージが API に渡り、**文脈を保った**応答が返る。

## 受け入れ基準

- [x] マルチターンのプロンプトで「直前の指示」を踏まえた回答になる。
- [x] N は定数または環境変数で上限（暴走とトークン節約）。
- [x] 永続ストアは **不要**（メモリ内またはクライアントからの再送で可）。

## タスク

- [x] リクエストスキーマに `messages[]` または同等を追加。
- [x] `run-agent.ts` が Responses API に履歴を渡す形式に変換。
- [x] UI（E02）が **過去メッセージを同梱**して POST する。

## 技術メモ

- **最初は最小**。長期記憶・DB は `project-overview` の将来拡張。
- **実装**: `POST /api/chat` は `message`（必須）と `history[]`（任意、`role` / `content`）。[`src/agent/run-agent.ts`](../../../../src/agent/run-agent.ts) が初回 `responses.create` の `input` に `ResponseInput` 配列を渡す。最新ユーザー本文は常に `message` を正とし、履歴末尾が `user` のときは上書き。件数上限は環境変数 `CHAT_HISTORY_MAX_MESSAGES`（未設定・無効時は既定 30、末尾から切り詰め）。
