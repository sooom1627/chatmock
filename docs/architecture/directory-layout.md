# ディレクトリレイアウト（feature-based・三層分離）

Next.js App Router 向けに、Expo Router 由来の **feature / shared / services(config)** イメージを移植した構成。本プロジェクトではレイヤーを次の三つに分ける。

| レイヤー | 配置 | 実行環境 |
|----------|------|----------|
| **フロントエンド** | `src/features/support-chat/` | ブラウザ（`'use client'` を必要なモジュールに付与） |
| **エージェント** | `src/agent/` | サーバのみ（OpenAI・プロンプト・ツール定義・`run-agent`） |
| **Vertex AI** | `src/vertex-ai/` | サーバのみ（認証・Discovery Engine・結果型） |

## 接合点（どこで繋ぐか）

1. **HTTP 境界** — `src/app/api/chat/route.ts`  
   リクエストの入出力（SSE 等）と、エージェント実行の呼び出しだけを担当する。**薄いオーケストレータ**。
2. **ツール実行境界** — `src/agent/run-agent.ts`（または同層のヘルパー）  
   モデルが `vertex_search` を要求したときは **`src/vertex-ai`** のみを呼ぶ。`mistore_events` は公式 JSON への HTTP、`fetch_page` は許可ドメインの URL を `fetch`。`shinjuku_brand` は CSV を同一サーバ内で読む。OpenAI と Vertex / 外部 HTTP のロジックを route 層で混ぜない。
3. **UI と API** — `useChat`（`@ai-sdk/react` + `DefaultChatTransport`）がブラウザから **`POST /api/chat`**（UI メッセージ SSE）を呼ぶ。専用の `postChat` ラッパは **不要**（旧 `support-chat/api/post-chat` は廃止済み）。Vertex や OpenAI SDK を **フロントから import しない**方針は変わらない。

依存の向き:

```text
app (page)     → features/support-chat  （UI）
app/api/chat   → agent                    （＋必要なら vertex-ai は agent 経由のみ）
agent          → vertex-ai                （ツール実装時）
features       → （共有は shared のみ。agent / vertex-ai を直接 import しない）
```

## リポジトリツリー（目標）

```text
chatmock/
├── public/
├── docs/
│   ├── architecture/
│   │   └── directory-layout.md   # 本ファイル
│   └── project-overview.md
├── src/
│   ├── app/                      # Next.js App Router（ルーティングのみ薄く）
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── globals.css
│   │   └── api/
│   │       └── chat/
│   │           ├── route.ts
│   │           └── parse-ui-messages.ts
│   ├── features/
│   │   └── support-chat/         # フロントエンド feature
│   │       ├── components/       # ChatWindow, ChatInput, MessageList …
│   │       ├── contexts/         # 必要時のみ
│   │       ├── hooks/
│   │       ├── types/
│   │       ├── docs/             # feature 固有メモ
│   │       └── index.ts          # 公開 API（ChatWindow; SupportChatScreen は別名）
│   ├── agent/                    # エージェントレイヤー（サーバ専用）
│   │   ├── instructions.ts
│   │   ├── tools.ts
│   │   ├── run-agent.ts
│   │   └── index.ts
│   ├── vertex-ai/                # Vertex AI Search レイヤー（サーバ専用）
│   │   ├── auth.ts
│   │   ├── search.ts
│   │   ├── types.ts
│   │   └── index.ts
│   ├── shared/                   # 横断 concern（最小限に）
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── types/
│   │   └── utils/
│   └── config/                   # 環境・定数の読み出し（バリデーションは段階的に）
├── AGENTS.md
└── 設定ファイル（package.json, tsconfig.json, …）
```

`support-chat` 内に `screens/` を置くのは**任意**（複数画面へ分割するとき）。現状は `app/page.tsx` が `ChatWindow` を直接マウントする。

## Expo 例との対応

| イメージ上のフォルダ | 本プロジェクトでの役割 |
|---------------------|------------------------|
| `app/`（Expo Router） | `src/app/`（Next App Router） |
| `assets/` | `public/`（静的アセット。フォントは `layout` + `next/font` も利用） |
| `src/features/[feature]/` | `src/features/support-chat/`（プロダクト feature 名を具体化） |
| `src/services/` | **`src/agent/` + `src/vertex-ai/`** に分割（「外部」だが責務が異なるため） |
| `src/config/` | `src/config/`（共通） |

複数 feature が増える場合は `src/features/<name>/` を並べる。`agent` と `vertex-ai` は **アプリ全体のインフラに近い**ため `features/` 配下には置かず、トップレベルの `src/agent` / `src/vertex-ai` とする。

### サーバー専用のドメイン feature（例: 店頭ブランド）

UI を持たず **データ＋サーバー専用ロジック**だけのドメインは、同じく `src/features/<name>/` に置き、`server/` 以下に `import "server-only"` を付けたモジュールをまとめる。CSV などの静的データは `data/`。エージェントのツール実装（OpenAI I/O・`collectedSources`）は `src/agent/tools/` に薄く残し、`features/.../server` を import する。

```text
src/features/shinjuku-brand/
├── data/
│   └── shinjuku-brand.csv
├── types.ts                 # 共有しうる型（クライアントに import させない運用でも可）
└── server/
    ├── index.ts             # server-only の公開 API
    ├── floor-guide.ts       # 純粋な URL・表記ロジック
    └── brand-dataset.ts     # CSV 読込・索引・検索
```

## import エイリアス

`tsconfig.json` の `paths`: `@/*` → `./src/*`。

例: `import { runAgent } from '@/agent'`、`import { ChatWindow } from '@/features/support-chat'`（後方互換で `SupportChatScreen` は `ChatWindow` の別名として export）。
