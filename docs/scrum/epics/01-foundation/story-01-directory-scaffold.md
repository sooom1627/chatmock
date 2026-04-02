# E01-S01 — ディレクトリ scaffold（責務分離・feature-based）

## エピック

[E01 — ディレクトリ scaffold と環境設定](./epic.md)

## ストーリー（ユーザー価値）

開発者が **どこに何を書くか** を迷わず、**フロント / エージェント / Vertex** の三層が崩れず、後からツール・検索・可観測性を足しても **単一責任のまま拡張**できる。

## 受け入れ基準

- [x] 下記ツリー相当のパスがリポジトリに存在する（中身はプレースホルダーで可）。
- [x] **接合点**が文書化されている: `src/app/api/chat/route.ts`（HTTP）、`run-agent` → `vertex-ai`（ツール）。
- [x] `AGENTS.md` / [`docs/architecture/directory-layout.md`](../../../architecture/directory-layout.md) と矛盾しない。

## 目標ディレクトリ（リポジトリルート基準）

詳細は **[`docs/architecture/directory-layout.md`](../../../architecture/directory-layout.md)** を正とする。

```text
chatmock/
  src/
    app/
      page.tsx
      layout.tsx
      globals.css
      api/chat/route.ts
    features/support-chat/
      api/
      components/     # ChatWindow, ChatInput, MessageList
      contexts/
      hooks/
      types/
      docs/
      index.ts
    agent/
      instructions.ts
      tools.ts
      run-agent.ts
      index.ts
    vertex-ai/
      auth.ts
      search.ts
      types.ts
      index.ts
    shared/
      components/, hooks/, types/, utils/
    config/
```

`screens/` は任意（[`docs/architecture/directory-layout.md`](../../../architecture/directory-layout.md) 参照）。E02 時点では `page.tsx` が `ChatWindow` を直接マウントする。

## タスク

- [x] `src/app/page.tsx` — `ChatWindow` を主にマウントするだけに近づける（公開 API の別名可）。
- [x] `src/app/api/chat/route.ts` — 薄いオーケストレータ（E05 で `runAgent` 接続）。
- [x] `src/agent/instructions.ts` — system prompt（E03）。
- [x] `src/agent/tools.ts` — `vertex_search` schema（E03）。
- [x] `src/agent/run-agent.ts` — Responses API ループ（E05）。
- [x] `src/vertex-ai/search.ts` / `auth.ts` / `types.ts`（E04）。
- [x] `src/features/support-chat/` — Chat UI・`postChat` クライアント・型。
- [x] `tsconfig` の `paths`: `@/*` → `./src/*`。
- [x] `.gitignore` に `.env.local` が含まれることを確認（併せて `.env.local.example` は `!.env.local.example` でコミット可）。

## 技術メモ

- **フロント feature** は `agent` / `vertex-ai` を **import しない**。API は `/api/chat` のみ。
- `server-only` でサーバモジュールをマークする（`src/agent` 全主要モジュール・`src/vertex-ai` の `auth` / `search`）。

## 実装メモ（完了時点）

- `src/shared/*` と `features/support-chat/contexts` / `hooks` は `.gitkeep` でパスのみ確保。
- `run-agent` は E05 までスタブ（`Error` スロー）可。
