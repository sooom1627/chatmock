# AGENTS — 実装・自動エージェント向け

このファイルは **技術スタック、境界、ディレクトリ、不変条件** を中心に書く。プロダクトの目的・背景・意思決定の説明は [`docs/project-overview.md`](./docs/project-overview.md)（HTML コメントによる annotation 付き）を参照。

---

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

---

## 技術スタック

| 区分 | 採用 | 備考 |
|------|------|------|
| フレームワーク | **Next.js** App Router | `app/` 構成。`package.json` のバージョンに従う（現状 **16.2.2**）。 |
| UI | **React** | 現状 **19.2.x**。 |
| スタイル | **Tailwind CSS** | v4（`@tailwindcss/postcss`）。**UI のスタイリングは Tailwind を標準とする。** 配線・方針は下記「Tailwind CSS（エージェント向け）」。 |
| 言語 | **TypeScript** | |
| チャット UI・ストリーム | **Vercel AI SDK** | `ai`, `@ai-sdk/react` — **`useChat`**。SSE で受信。 |
| LLM | **OpenAI** | **Responses API** + function / tool calling（`openai` 公式 SDK）。チャット応答の **トークンストリームは未対応**（`runAgent` 完了後に UI SSE で本文を送出）。 |
| 社内ドキュメント検索 | **Vertex AI Search** | 実行は **`src/vertex-ai/search.ts`** が Discovery Engine **v1 REST**（`:search`）で実施。型・proto 参照に `@google-cloud/discoveryengine` を利用可。Next.js サーバ内のみ。別ホスト化しない。 |
| ページ取得（ツール） | **fetch_page** | `fetch_page` ツール（`src/agent/tools/fetch-page.ts`）。指定 URL のページ本文を取得して返す。許可ドメインのみ。外部検索 API 不要。 |
| 店頭ブランド（ツール） | **shinjuku_brand** | `shinjuku_brand` ツール（`src/agent/tools/shinjuku-brand.ts` → `@/features/shinjuku-brand/server`）。データは `src/features/shinjuku-brand/data/shinjuku-brand.csv`。 |
| GCP 認証 | **google-auth-library** | サービスアカウント等。ローカルは `GOOGLE_APPLICATION_CREDENTIALS`。 |

※ バージョンは `package.json` を正とする。スタック変更時はこの表を更新する。

### Tailwind CSS（エージェント向け）

- **必須方針**: フロント（`src/app/*`、`src/features/*`、`src/shared/*`）の見た目・レイアウトは **Tailwind CSS** で実装する。新規画面・コンポーネントはユーティリティクラスを主とする。別スタイルフレームワークや大きな生 CSS の追加は、既存方針との衝突がない場合のみ検討する。
- **配線**: `postcss.config.mjs`（`@tailwindcss/postcss`）、`src/app/globals.css`（`@import "tailwindcss"`）。`src/app/layout.tsx` で `./globals.css` を import。Tailwind v4 の conventions に従う。

---

## ランタイム構成

```text
Browser (features/support-chat)
    → POST /api/chat  (UI message SSE, useChat)
        → src/agent/run-agent.ts
            → OpenAI Responses API + tools
                → tool: vertex_search
                    → src/vertex-ai/search.ts → Vertex AI Search
                → tool: mistore_events
                    → mistore.jp 公式 events.json（HTTP GET、同一サーバ内）
                → tool: fetch_page
                    → 指定 URL のページ本文を fetch（同一サーバ内、許可ドメインのみ）
                → tool: shinjuku_brand
                    → src/features/shinjuku-brand/data/shinjuku-brand.csv を読み取り（同一サーバ内）
```

- **単一デプロイ単位**: UI・BFF・ツール実行は同一 Next.js プロセス（または同一アプリのサーバ）に置く。Vertex 専用の別サービスを立てない。
- **通信**: チャット応答は **SSE 必須**（`useChat` との整合）。

---

## コンポーネント責務（システム境界）

| コンポーネント | 責務 |
|----------------|------|
| `src/app/api/chat/route.ts` | **接合点**: リクエスト受付、エージェント実行の起動、**SSE 出力**（段階導入）。薄く保つ。 |
| `src/agent/run-agent.ts` | OpenAI 呼び出し、ストリーム、tool ループ。Vertex は **この層からのみ** `src/vertex-ai` を呼ぶ。 |
| `src/agent/tools/` | `vertex_search` / `mistore_events` / `fetch_page` / `shinjuku_brand` の **JSON schema** とハンドラ。 |
| `src/agent/instructions.ts` | system メッセージ。**詳細方針**はコードを正とする。 |
| `src/vertex-ai/*` | 認証（`auth.ts`）、**REST 検索**（`search.ts` + `getAccessToken`）、**結果の正規化**（`NormalizedSearchHit`、上位件数・スニペットの軽量 HTML 除去。0 件は `[]`）。詳細は `search.ts` のコメント。 |
| `src/features/support-chat/*` | **フロントレイヤー**: UI・`useChat`（`/api/chat` SSE）・型。`agent` / `vertex-ai` を import しない。 |

---

## リポジトリ構成（feature-based・三層）

詳細・Expo 例との対応は [`docs/architecture/directory-layout.md`](./docs/architecture/directory-layout.md)。

```text
src/
  app/                    # Next.js App Router（ルーティング・API 入口）
    page.tsx
    api/chat/route.ts
  features/support-chat/  # フロントエンド feature
    api/, components/, hooks/, types/, contexts/, docs/（必要なら screens/）
  agent/                  # エージェントレイヤー（サーバのみ）
    instructions.ts, tools.ts, run-agent.ts
  vertex-ai/              # Vertex AI Search レイヤー（サーバのみ）
    auth.ts, search.ts, types.ts
  shared/                 # 横断 UI / util（最小限）
  config/
```

`@/*` は `./src/*` に解決される（`tsconfig.json` の `paths`）。

---

## 環境変数

| 変数 | 用途 |
|------|------|
| `OPENAI_API_KEY` | OpenAI API |
| `OPENAI_MODEL` | 既定モデル ID |
| `GOOGLE_CLOUD_PROJECT` | GCP プロジェクト |
| `GOOGLE_CLOUD_LOCATION` | 例: `global` |
| `VERTEX_ENGINE_ID` | Vertex AI Search のエンジン ID（実装は `…/engines/{id}/servingConfigs/…` パス。dataStores のみの構成は `search.ts` の組み立て要変更） |
| `CHAT_HISTORY_MAX_MESSAGES` | 会話履歴として Responses API に渡すメッセージ数上限（user/assistant 合算、末尾から切り詰め）。未設定または無効値時は `run-agent.ts` 内の既定（30） |
| `GOOGLE_APPLICATION_CREDENTIALS` | ローカル等での SA JSON パス |

`.env.local` はコミットしない。

---

## ツール契約

- **`vertex_search`**: 実装でリネームする場合は `src/agent/tools/` と instructions を一括更新。
- **`mistore_events`**: 伊勢丹新宿店公式 `events.json` を取得し、開催中イベントを正規化して返す。リネーム時も同上。
- **`fetch_page`**: 指定 URL のページ本文を取得して返す。許可ドメイン（`isetan.mistore.jp` 等）のみ。リネーム時も `src/agent/tools/`・instructions を一括更新。
- **`shinjuku_brand`**: 新宿店店頭ブランド CSV を検索し、フロア・売場・カテゴリ・電話等の正規化配列を返す。リネーム時も同上。
- **実行場所**: サーバのみ。クライアントから Vertex・mistore・CSV を直接呼ばない。
- **入力/出力**: Vertex 結果は `src/vertex-ai/types.ts` の `NormalizedSearchHit` に準拠。イベントはツール内で正規化し、モデルには **正規化済み** の要約・URL 等のみ渡す（生 HTML 丸投げ禁止）。`fetch_page` の参照用メタデータは `NormalizedSearchHit` 形で `collectedSources` にマージする。`shinjuku_brand` は **1 件以上ヒットしたとき**、CSV `floor` に応じた **館・階ごとの公式フロアガイド URL** を各 `location` の `floorGuideUrl` / `floorGuideTitle` で返し、**URL 単位で重複を除いて** `collectedSources` にマージする（`30` 台などマップ不能コードは総合フロア一覧 URL にフォールバック。実装は `floorGuideUrlForFloorCode`）。

---

## 不変条件（運用・設計）

1. Vertex のための **追加ホスト / 専用中継サービス**を増やさない。
2. チャット応答は **SSE**（ストリーミング後回しにしない）。
3. ツールは **`vertex_search`**（Vertex）、**`mistore_events`**（公式イベント JSON）、**`fetch_page`**（URL ページ本文取得）、**`shinjuku_brand`**（店頭ブランド CSV）の **4 本**。いずれも同一 Next.js サーバ内で実行し、専用中継サービスは増やさない。
4. **OpenAI** と **Vertex 呼び出し**の責務を混ぜない（`vertex_search` が Vertex 層の唯一の入口。`fetch_page` と `shinjuku_brand` は Vertex を経由しない）。

---

## 実装ルール（エージェントが守ること）

1. Route Handler にドメインロジックを詰め込みすぎない → `src/agent` / `src/vertex-ai` へ。
2. **Backend 疎通 → ツール → UI** の優先順。
3. 検索 0 件は **正常系**。ユーザー向けコピーは overview の「エラーハンドリング」と整合。
4. 長い検索結果は **上位 N 件**に切り詰め、ノイズ除去してから LLM へ。

---

## エラー時の振る舞い（技術）

| 事象 | 振る舞い |
|------|----------|
| Vertex 呼び出し失敗 | SSE でユーザー向けに検索不能を伝えつつ終了。詳細はサーバログのみ。 |
| `fetch_page` 失敗（ドメイン不許可・取得エラー） | ツール結果として `domain_not_allowed` または `fetch_failed` を返し、モデルが案内文を生成。詳細はサーバログのみ。 |
| `shinjuku_brand` データ読込失敗 | ツール結果として `brand_data_failed` を返し、モデルが案内文を生成。詳細はサーバログのみ。 |
| `shinjuku_brand` で locations が 0 件 | 正常完了扱い。モデルに「データ上は該当なし」と回答させ、表記変更での再試行可。 |
| 検索 0 件（Vertex） | 正常完了扱い。モデルに「見つからなかった」と回答させる。 |
| OpenAI 失敗 | SSE 終了、クライアントに汎用エラー。スタックや生メッセージを UI に出さない。 |

---

## マイルストーン（技術チェックリスト）

| ID | 内容 |
|----|------|
| M1 | `useChat` + `/api/chat` ダミー SSE |
| M2 | OpenAI streaming（ツールなし） |
| M3 | `vertex_search`：tool ループ + Discovery Engine 実呼び出し + 正規化（**検索のダミー分岐は採用しない**。`docs/scrum/.../story-m2-dummy-vertex-tool.md`） |
| M4 | 直近 N ターンの履歴（`useChat` の `messages` → `run-agent` の `ResponseInput`、`CHAT_HISTORY_MAX_MESSAGES`） |
| M5 | **E06-M5 実装済み**: `useChat` + UI メッセージ SSE、loading/timeout/汎用エラー、`instructions`（0件 vs 検索失敗の日本語方針）。旧チェックリストの **M6（UI・エラー・SSE）相当を含む**。 |
| M6 | トークン単位 LLM ストリーム等の追加改善（未着手・任意） |

---

## 初期スコープ外（短リスト）

大規模なツール数・複雑なツールルーティングの本番運用、マルチエージェント、管理画面、監査 UI、複雑な citation パイプライン、human-in-the-loop、_evaluation 基盤、マルチテナント。詳細は overview。

---

## 関連ドキュメント

- [`docs/project-overview.md`](./docs/project-overview.md) — プロジェクト概要、意思決定の背景、スコープ、エージェントの振る舞い方針（**annotation は本文外の HTML コメント**）。
- [`docs/scrum/README.md`](./docs/scrum/README.md) — **エピック / ストーリー / タスク**（実装順・垂直分割バックログ。マイルストーン表記は本ファイルの M* とは粒度が異なる場合あり）。
- [`docs/architecture/directory-layout.md`](./docs/architecture/directory-layout.md) — **ディレクトリ方針**（feature / agent / vertex-ai の分離と接合点）。
