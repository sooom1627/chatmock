# E01-S01 — ディレクトリ scaffold（責務分離）

## エピック

[E01 — ディレクトリ scaffold と環境設定](./epic.md)

## ストーリー（ユーザー価値）

開発者が **どこに何を書くか** を迷わず、後からツール・検索・可観測性を足しても **単一責任のまま拡張**できる。

## 受け入れ基準

- [ ] 下記ツリー相当のパスがリポジトリに存在する（中身はプレースホルダーで可）。
- [ ] 各ファイルの **単一責務** が README またはコメント 1 行で分かる。
- [ ] `AGENTS.md` / 本ドキュメントのパス記述と矛盾しない。

## 目標ディレクトリ（リポジトリルート基準）

```text
chatmock/
  app/
    page.tsx
    api/
      chat/
        route.ts
  lib/
    agent/
      instructions.ts
      tools.ts
      run-agent.ts
    vertex/
      auth.ts
      search.ts
      types.ts
  components/
    chat/
      ChatWindow.tsx
      ChatInput.tsx
      MessageList.tsx
```

## タスク

- [ ] `app/page.tsx` — チャット画面のエントリ（子を組み立てるだけに近づける）。
- [ ] `app/api/chat/route.ts` — フロントからの問い合わせ受付（実装は E05 で本格化、プレースホルダー可）。
- [ ] `lib/agent/instructions.ts` — Customer Service 相当 system prompt（E03 で文案確定）。
- [ ] `lib/agent/tools.ts` — `vertex_search` の JSON schema（E03）。
- [ ] `lib/agent/run-agent.ts` — Responses API の 1 往復またはループ（E05 と連携）。
- [ ] `lib/vertex/search.ts` — Discovery Engine / Vertex AI Search 呼び出し（E04）。
- [ ] `lib/vertex/auth.ts` — Google アクセストークン取得（E04）。
- [ ] `lib/vertex/types.ts` — 検索結果正規化用の型（title / url / snippet / score 等）。
- [ ] `components/chat/ChatWindow.tsx` — レイアウトまたはコンテナ。
- [ ] `components/chat/ChatInput.tsx` — 入力・送信。
- [ ] `components/chat/MessageList.tsx` — メッセージ一覧表示。
- [ ] `.gitignore` に `.env.local` が含まれることを確認。

## 技術メモ

- 最初は **空実装・ TODO コメント** でよい。E06 のマイルストーン順に肉付けする。
