# chatmock

OpenAI と Vertex AI Search を組み合わせたカスタマーサポート向けチャットのモック／実装用 Next.js プロジェクトです。

| ドキュメント | 内容 |
|--------------|------|
| [`AGENTS.md`](./AGENTS.md) | **技術スタック、境界、ディレクトリ、不変条件**（実装・AI エージェント向け） |
| [`docs/project-overview.md`](./docs/project-overview.md) | **プロジェクト概要・意思決定・振る舞い方針**（HTML コメント annotation 付き） |
| [`docs/scrum/README.md`](./docs/scrum/README.md) | **エピック / ストーリー / タスク**（垂直分割バックログ） |
| [`docs/architecture/directory-layout.md`](./docs/architecture/directory-layout.md) | **ディレクトリ構成**（feature / agent / Vertex AI の分離） |

## Getting Started

環境変数: リポジトリルートの [`.env.local.example`](./.env.local.example) を `.env.local` にコピーし、値を埋めてください（`.env.local` はコミットしません）。

開発サーバーを起動:

```bash
npm run dev
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開きます。

本番の障害調査では、サーバー stderr の `console.error`（`[api/chat]`）を主に見てください。リクエスト形式エラーは `console.warn`（`[api/chat] bad request`）に `requestId` が付きます。

`POST /api/chat` は JSON で `{ "message": string, "history"?: { "role": "user" | "assistant", "content": string }[] }` を送り、応答は `{ "reply": string }` です。

## Learn More

- [Next.js Documentation](https://nextjs.org/docs)
- このリポジトリ固有のエージェント設計: [`AGENTS.md`](./AGENTS.md)
- 実装手順（スクラム式）: [`docs/scrum/README.md`](./docs/scrum/README.md)
