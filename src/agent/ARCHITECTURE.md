# Agent 設計ドキュメント

`src/agent/` 配下のエージェント層の設計を記す。プロジェクト全体の境界・スタックは [`AGENTS.md`](../../AGENTS.md) を参照。

---

## 1. 設計思想

### 目的

伊勢丹新宿店向けサポートチャットの **サーバ側エージェント**。OpenAI **Responses API**（`responses.stream`）と **function / tool calling** で、社内ドキュメント検索・公式データ・必要時のページ取得を組み合わせ、**チャット内で事実に基づく回答**を組み立てる。

### 原則

- **責務の分離**: Model（設定・クライアント）/ Tools（スキーマ・レジストリ・ハンドラ）/ Instructions（システム指示の組み立て）/ Guardrails（出力検査）をファイル単位で分離し、ルートハンドラにドメインロジックを書かない。
- **単一デプロイ・単一プロセス**: Vertex AI Search・公式 JSON・CSV・`fetch` はいずれも同一 Next.js サーバ内のツールから呼ぶ（専用中継サービスを増やさない）。`AGENTS.md` の不変条件と一致させる。
- **事実優先・ハルシネーション抑制**: 回答の根拠はツール出力と許可ドメイン内の一次情報に寄せ、推測で埋めない方針を Instructions で固定する。
- **正常系としての「該当なし」**: 検索 0 件・イベント 0 件・ブランド 0 件はエラーではなく、モデルがユーザー向けに「見つからない」「催事なし」等と述べる。
- **ガードレールは補助線**: 出力ガードレールは現フェーズ **ログ + トレースのみ**（レスポンスはブロックしない）。プロンプト以外の最低限の安全网として機能させる。

### OpenAI コンポーネントとの対応（概念的）

| 概念 | 実装の所在 |
|------|-----------|
| Model | `model/config.ts`（環境変数・`OpenAI` クライアント） |
| Tools | `tools/schemas.ts`、各 `tools/*.ts` ハンドラ、`tools/registry.ts` |
| Instructions | `instructions/*.ts` → `buildSystemInstructions()` |
| Guardrails | `guardrails/`（現状は Output のみ実装） |

---

## 2. 設計概要

### ランタイム上の位置

```text
Browser (support-chat, useChat)
  → POST /api/chat（UI メッセージ SSE）
  → runAgent（本ドキュメントのエントリ）
  → executeLoop（Responses API ストリーム + ツールループ）
  → 各ツール（vertex_search / mistore_events / fetch_page / shinjuku_brand）
```

- **ストリーミング**: `onTextDelta` でテキストデルタを route 経由で SSE へ流す。ツール実行中は接続維持のため API 側で heartbeat を送る（`route.ts`）。
- **参照リンク**: `ToolContext.collectedSources` に積んだ `NormalizedSearchHit[]` をループ終了時に丸める。**チャット下部「参照」は最大 5 件**（`loop.ts` の `MAX_REFERENCE_SOURCES`）。
- **ツールの絞り込み**: `AgentInput.enabledTools` が渡された場合、`filterToolSchemas` で OpenAI に渡す `tools` だけを制限する（UI のツール切り替えと連動）。
- **検索揺れ対応**: `AgentInput.searchVariance`（`mistoreEvents` / `shinjukuBrand`、省略＝ON）で、該当ツールのサーバ正規化・別表記展開と `buildSearchGuidelines` の誘導文をまとめて切り替える（`ToolContext.searchVariance` と連動）。

### 図表（draw.io）

フローチャート・シーケンス相当の**図式**は Mermaid ではなく、draw.io / diagrams.net 用 XML として別ファイルに置いている（Cursor や GitHub のプレビューに依存しない）。

| ファイル | [`diagrams/agent-architecture.drawio`](./diagrams/agent-architecture.drawio) |
|----------|-------------------------------------------------------------------------------|
| 開き方 | VS Code / Cursor の [Draw.io Integration](https://marketplace.visualstudio.com/items?itemName=hediet.vscode-drawio)、[diagrams.net](https://app.diagrams.net/) へ「デバイスから開く」、など |

**可視化**

1. **ブラウザ（開発時）**: `pnpm diagrams:export` で `public/diagrams/export/*.svg` を生成し、`pnpm dev` 起動後に **`/dev/diagrams`** を開く（本番では 404）。
2. **エディタ**: `.vscode/extensions.json` が推奨する **Draw.io Integration** で `.drawio` を開くとその場でプレビュー・編集できる。
3. **SVG の再生成**: ルートで `pnpm diagrams:export`。**draw.io デスクトップ**の CLI（環境変数 **`DRAWIO`**、PATH の `drawio`、または macOS 標準パス）で 4 シートをページ 0〜3 として `01-orchestration.svg` … `04-loop-summary.svg` に出力する。Docker 派は [rlespinasse/drawio-export](https://github.com/rlespinasse/drawio-export) 等で同等の SVG を `public/diagrams/export/` に置けばよい。

シート名（タブ）と内容:

| シート | 内容 |
|--------|------|
| **01 オーケストレーション詳細** | `executeLoop`：ストリーム → `function_call` 有無 → 並列ツール実行 → `maxRounds` → `previous_response_id` で再ストリーム |
| **02 ツールの使い分け** | 質問の意図と第一候補ツール（`instructions/search-guidelines.ts` の目安を図示。配置は編集可） |
| **03 HTTP〜ツール実行（概略）** | `api/chat` → `runAgent` → `executeLoop` → Registry と各バックエンド → SSE |
| **04 ツールループ要約** | `buildModelInput` からの短いループ（§3.4 の要約と同旨） |

### 4 本のツール（不変条件）

| 名前 | 役割 |
|------|------|
| `vertex_search` | Vertex AI Search 経由で社内ドキュメント検索。ヒットはモデルへ全件渡しつつ、参照欄には **呼び出しあたりスコア順最大 3 件**（`vertex-search.ts`）を URL 重複なくマージ。 |
| `mistore_events` | 公式 `events.json` を `@/features/mistore-events/server` 経由で取得・正規化。`queries`（文字列配列）は必須。**`[]` で開催中全件**、要素ありは **OR** で部分一致絞り込み。**`collectedSources` にはマージしない**（参照欄がイベント URL で溢れるのを防ぐ）。 |
| `fetch_page` | 許可ドメインのみ URL の本文を取得。参照用メタデータを `NormalizedSearchHit` 形で `collectedSources` にマージ。 |
| `shinjuku_brand` | 店頭ブランド CSV を `@/features/shinjuku-brand/server` で検索。引数は **`queries`（文字列配列・OR）**。**1 件以上ヒット時**、館・階に応じた **フロアガイド URL** を URL 単位で重複除去して `collectedSources` にマージ。モデルには `locations`（と任意で `truncated`）を JSON で返す。 |

### データフロー（一文）

ユーザー発話と履歴を `buildModelInput` で **Responses API 向け `ResponseInput`** にし、各ラウンドでモデルが `function_call` を返せば `executeToolCall` でハンドラを実行 → `function_call_output` を **`previous_response_id` 継続**のストリームに渡す、を最大 `maxRounds` 回まで繰り返す。

### オーケストレーション（ツールループの実装）

`executeLoop`（`loop.ts`）の制御構造。**同一の会話ターン内**で「モデルがツールを要求する → サーバが実行 → またモデル」が繰り返される。並列の `function_call` が複数あれば、**同じラウンド内で** `executeToolCall` を並列実行し、まとめて次の `streamResponseRound` に渡す。

**図**: [図表（draw.io）](#図表drawio)のシート「**01 オーケストレーション詳細**」。

**補足**

- 初回の `input` はユーザーメッセージ列のみ。2 ラウンド目以降の `input` は **直前レスポンスに紐づくツール出力アイテムの並び**（OpenAI の `function_call_output` 形式）。
- `onTextDelta` は各 `streamResponseRound` でストリームイベントから呼ばれ、route が SSE の本文チャンクに繋ぐ。
- ループ終了後に `runOutputGuardrails`（`run-agent.ts`）が **本文に対してのみ**走る（ツール出力自体は対象外）。

### ツールの使い分け（モデル／Instructions の目安）

**いつどのツールを選ぶか**の読み替え用。**図**は [図表（draw.io）](#図表drawio)のシート「**02 ツールの使い分け**」。厳密な分岐は `instructions/search-guidelines.ts` と各ツールの `description`（`tools/schemas.ts`）が正本。**複数必要な質問では連続・並列の tool ラウンドで組み合わせる**（例: 催事と施設案内の両方）。

| ざっくりした質問の型 | 第一候補ツール | コメント |
|----------------------|----------------|----------|
| いまの催事・イベント | `mistore_events` | `queries` は strict のため必須（全件は `[]`、複数語は OR） |
| ○○ブランドはどこ | `shinjuku_brand` | 0 件なら表記変更で再呼び出し。規約・一般案内は `vertex_search` |
| 営業時間・免税・授乳室など | `vertex_search` | ブランド「棚場」以外の施設・サービス |
| 検索結果ページを読みたい | `fetch_page` | キーワード検索はしない。許可ドメインのみ |
| 専用ツールが空振り | `vertex_search` → 再試行 | Instructions の「専用ツールが空振り・使えないとき」 |

---

## 3. 詳細

### 3.1 ディレクトリ構成

```text
src/agent/
├── model/
│   └── config.ts              # Model: env・ModelConfig・OpenAI client
├── tools/
│   ├── schemas.ts             # 4 ツールの FunctionTool（strict JSON Schema）
│   ├── vertex-search.ts
│   ├── mistore-events.ts
│   ├── fetch-page.ts
│   ├── shinjuku-brand.ts
│   ├── registry.ts             # ToolRegistry・executeToolCall・ToolContext
│   └── index.ts                # TOOL_SCHEMAS・filterToolSchemas・createDefaultRegistry
├── guardrails/
│   ├── types.ts
│   ├── output.ts               # url_domain_restriction・internal_leak_detection
│   └── index.ts                # runOutputGuardrails・DEFAULT_OUTPUT_GUARDRAILS
├── diagrams/
│   └── agent-architecture.drawio  # オーケストレーション等の draw.io 図（複数シート）
├── instructions/               # システム指示セクション（結合は index.ts）
├── loop.ts                     # executeLoop・ツールループ・参照ソース上限
├── observability.ts            # createTracer（既定は no-op）・TraceEvent の re-export
├── types.ts                    # AgentInput / AgentResult・buildModelInput・sanitizeHistory
├── run-agent.ts                # runAgent ファサード
├── index.ts                    # 公開: runAgent, AgentInput, AgentResult
└── ARCHITECTURE.md             # 本ファイル
```

構造化トレースの **型** は `src/shared/types/trace.ts`（サーバ・クライアント両方から import 可能）。

### 3.2 コンポーネント責務

| ファイル | 責務 | 主な依存 |
|----------|------|----------|
| `model/config.ts` | `OPENAI_*` / `CHAT_HISTORY_MAX_MESSAGES` の読取・`OpenAI` 生成 | `openai` |
| `tools/schemas.ts` | 4 ツールの `FunctionTool` 定義 | なし |
| `tools/vertex-search.ts` | Vertex 検索・ツール出力 `{ hits }`・参照用ヒットの一部のみマージ | `@/vertex-ai/search` |
| `tools/mistore-events.ts` | `{ events, truncated? }`・参照欄にはマージしない | `@/features/mistore-events/server` |
| `tools/fetch-page.ts` | 本文抽出・`{ url, title, content }` またはエラー・参照マージ | `cheerio` |
| `tools/shinjuku-brand.ts` | `{ locations, truncated? }` または `brand_data_failed`・フロアガイド参照マージ | `@/features/shinjuku-brand/server` |
| `tools/registry.ts` | `ToolContext.collectedSources`・未登録名は `unknown_tool` | `@/vertex-ai/types` |
| `tools/index.ts` | `TOOL_SCHEMAS`・`filterToolSchemas`・`createDefaultRegistry` | 各ハンドラ |
| `instructions/index.ts` | `buildSystemInstructions()`：**本日の日付**前置 + 9 セクションを `---` で連結 | `./role` ほか |
| `guardrails/output.ts` | 許可ドメイン外 URL・内部情報リークの検出 | なし |
| `loop.ts` | `streamResponseRound`・並列 `function_call` 処理・`MAX_REFERENCE_SOURCES` で cap | `openai` |
| `observability.ts` | `createTracer(): () => void`（現状空実装） | `@/shared/types/trace` |
| `types.ts` | 履歴サニタイズ・最新 user 発話の正規化・`enabledTools` 型はここではなく `AgentInput` に宣言 | `openai` |
| `run-agent.ts` | 設定読込・`filterToolSchemas`・`executeLoop`・出力ガードレール | 上記全集約 |

### 3.3 エージェントフロー（シーケンス）

**図**: [§2 図表（draw.io）](#図表drawio)のシート「**03 HTTP〜ツール実行（概略）**」。`route.ts` → `runAgent`（`filterToolSchemas`）→ `executeLoop` → `executeToolCall`（`vertex_search` / `mistore_events` / `fetch_page` / `shinjuku_brand`）→ `function_call_output` を `previous_response_id` 継続のストリームへ → `AgentResult` → SSE（`text-delta`・`source-url`・`data-trace`）。

### 3.4 ツールループ（フローチャート）

**図**: [§2 図表（draw.io）](#図表drawio)のシート「**04 ツールループ要約**」（§2 の「01」との違いは、こちらが `buildModelInput` 起点の短い俯瞰）。

| 定数 / 設定 | 値 | 説明 |
|-------------|-----|------|
| `DEFAULT_LOOP_CONFIG.maxRounds` | 8 | ツール呼び出しラウンド上限 |
| `DEFAULT_CHAT_HISTORY_MAX_MESSAGES`（`model/config.ts`） | 30 | `CHAT_HISTORY_MAX_MESSAGES` で上書き可 |
| `DEFAULT_MAX_OUTPUT_TOKENS` | 1024 | `OPENAI_MAX_OUTPUT_TOKENS` で上書き可 |
| `DEFAULT_TEMPERATURE` | 0.3 | 問い合わせ向けに低め固定 |
| `MAX_REFERENCE_SOURCES`（`loop.ts`） | 5 | 返却 `sources` の上限 |
| `MAX_REFERENCE_HITS_PER_VERTEX_CALL`（`vertex-search.ts`） | 3 | 1 回の `vertex_search` で参照欄に載せる件数上限 |

### 3.5 ツール出力フォーマット（モデル向け JSON）

`function_call_output` の `output` に文字列化して入れる JSON の例：

```jsonc
// vertex_search — 正常
{ "hits": [{ "title": "...", "url": "...", "snippet": "...", "score": 0.85 }] }
{ "hits": [] }

// vertex_search — 異常
{ "error": "search_failed", "message": "Search could not be completed." }
{ "error": "invalid_arguments", "message": "..." }

// mistore_events — 正常（0 件も正常）
{ "events": [{ "title": "...", "floor": "...", "startDate": "...", "endDate": "...", "url": "...", "description": "..." }], "truncated": true }
{ "error": "fetch_failed" }
{ "error": "invalid_arguments", "message": "..." }

// fetch_page — 正常 / 異常
{ "url": "...", "title": "...", "content": "..." }
{ "error": "domain_not_allowed", "message": "..." }
{ "error": "fetch_failed", "message": "..." }

// shinjuku_brand — 正常 / 異常（locations が 0 件も正常完了）
{ "locations": [...], "truncated": true }
{ "error": "brand_data_failed", "message": "..." }
{ "error": "invalid_arguments", "message": "..." }

// レジストリ未登録
{ "error": "unknown_tool", "name": "...", "message": "..." }
```

`loop.ts` の `tool_result` トレースにおける `hitCount` は、パース済み JSON の **`hits` 配列長**からのみ付与。`events` / `locations` / `fetch_page` 成功体では **`hitCount` は未定義になりうる**（`error` の有無で失敗判定可能）。

### 3.6 Guardrails

| 型 | 実装状況 |
|----|----------|
| Input | `guardrails/types.ts` に型のみ（未実装） |
| Output | `url_domain_restriction`・`internal_leak_detection` |
| Tool | 型のみ（未実装） |

許可 URL ホスト（`guardrails/output.ts` と `fetch-page.ts` の方針と同期）: `isetan.mistore.jp`, `www.isetan.mistore.jp`, `www.mistore.jp`, `mistore.jp`, `mi-journey.jp`。

### 3.7 Observability

- **TraceEvent 型**: `src/shared/types/trace.ts`。
- **`createTracer()`**: 現状 **no-op**。実際の送出は `runAgent` に渡した **`onTrace`** 次第。`src/app/api/chat/route.ts` は各イベントを SSE の `data-trace` としてクライアントへ書き込む。
- **代表的なイベント**: `loop_start`, `model_call`, `tool_call`, `tool_result`, `loop_end`, `loop_error`, `guardrail_check`。
- **`tool_result.rawOutput`**: 長い場合は **先頭 2000 文字**に切り詰め、`truncated` フラグが立つ（`loop.ts`）。

### 3.8 システムプロンプト（Instructions）

`buildSystemInstructions()` が先頭に **「本日の日付」**（`ja-JP` ロケール）を置き、その後に次の 9 セクションを `\n\n---\n\n` で連結する。

| セクション（ファイル） | 内容の要約 |
|------------------------|------------|
| `role.ts` | 人格・店舗 |
| `response-policy.ts` | チャット完結・長さ・トーン |
| `question-classification.ts` | 分類・聞き返し |
| `search-guidelines.ts` | 4 ツールの使い分け・フォールバック |
| `context-resolution.ts` | フォローアップの文脈 |
| `answer-rules.ts` | 回答の組み立て |
| `tool-output.ts` | ツール JSON の解釈・フォールバック |
| `few-shot.ts` | 例 |
| `prohibitions.ts` | 禁止・URL 方針 |

### 3.9 履歴管理

- クライアントの `UIMessage[]` は `api/chat/parse-ui-messages` の `uiMessagesToAgentInput` で **`userMessage` と `history` に分割**。
- `buildModelInput` は `sanitizeHistory` で **user/assistant のみ**残し、**末尾 `maxHistoryMessages` 件**に切り詰める。
- **最新のユーザー発話**は `userMessage` を正とし、履歴末尾が assistant でも **必ず 1 ターンの user として付与**する。

### 3.10 エラーハンドリング（エージェント視点）

| 事象 | 扱い |
|------|------|
| Vertex 失敗 | ツール出力 `search_failed` |
| Vertex 0 件 | `{ "hits": [] }`（正常） |
| mistore 取得失敗 | `fetch_failed` |
| mistore 開催中 0 件 | `{ "events": [] }`（正常） |
| `fetch_page` ドメイン不許可 / 取得失敗 | `domain_not_allowed` / `fetch_failed` |
| `shinjuku_brand` データ障害 | `brand_data_failed` |
| `shinjuku_brand` locations 0 件 | 正常（モデルが「案内データ上は該当なし」等） |
| OpenAI `response.error` または status failed/cancelled | `assertResponseHealthy` で throw → route が汎用エラーを SSE |
| ループ上限 | `output_text` があれば返す。なければ `exceededMessage` |
| 未登録ツール | `unknown_tool` をツール結果として返す |
| ガードレール違反 | `console.warn` + `guardrail_check`（ブロックしない） |

### 3.11 環境変数（エージェント直接使用）

| 変数 | 説明 |
|------|------|
| `OPENAI_API_KEY` | 必須 |
| `OPENAI_MODEL` | 必須 |
| `OPENAI_MAX_OUTPUT_TOKENS` | 既定 1024 |
| `CHAT_HISTORY_MAX_MESSAGES` | 既定 30 |

Vertex 関連は `src/vertex-ai/`、`api/chat` のタイムアウトは `CHAT_CLIENT_TIMEOUT_MS` / `CHAT_SERVER_TIMEOUT_MS`（`route.ts`）を参照。

### 3.12 拡張ポイント

| 変更内容 | 主な編集箇所 |
|----------|----------------|
| 新規ツールの追加 | [`AGENTS.md`](../../AGENTS.md) の不変条件どおり **4 本固定**のため行わない。振る舞いの拡張は既存ハンドラ・スキーマ・Instructions の更新で対応する。 |
| 既存ツールのスキーマ / ハンドラ変更 | `tools/schemas.ts`・該当 `tools/*.ts`・`instructions` の該当セクション（リネーム時は一括） |
| プロンプト調整 | `instructions/*.ts` |
| 参照欄の件数・Vertex 参照マージ上限 | `loop.ts`・`vertex-search.ts` |
| UI でツールを切り替え | クライアントが `enabledTools` を POST→`filterToolSchemas` |
| トレースの保存先 | `onTrace` の実装（例: route 以外でログ基盤へ） |
| ガードレールでブロック | `runOutputGuardrails` で `pass: false` 時にテキスト差し替え等 |
