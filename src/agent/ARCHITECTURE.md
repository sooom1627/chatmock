# Agent 設計ドキュメント

本ドキュメントは `src/agent/` 配下のエージェント設計を記述する。
プロジェクト全体のアーキテクチャは [`AGENTS.md`](../../AGENTS.md) を参照。

---

## 1. 概要

伊勢丹新宿店の問い合わせ対応チャットボットのバックエンドエージェント。
**OpenAI 公式フレームワーク（Model / Tools / Instructions+Guardrails）** に準拠した
単一エージェント + ツールループ構成で、社内ドキュメント検索（Vertex AI Search）、
公式イベント一覧（`mistore_events` → mistore `events.json`）、および必要時の Web 検索（`web_search` → Google Custom Search + ページ本文取得）を組み合わせる。
Guardrails は OpenAI Agents SDK の 3 型（Input / Output / Tool）パターンを採用し、
Observability は trace-first 方式で構造化ログを出力する。

### 設計原則

- **OpenAI フレームワーク準拠**: Model / Tools / Instructions+Guardrails を明示的に分離する
- **チャット完結**: Web ページへの誘導ではなく、チャット内で質問を解決する
- **事実ベース**: 回答は検索結果に基づき、推測・ハルシネーションを排除する
- **Guardrails**: ルールベースの出力検証でプロンプトだけに依存しない安全性を確保する

---

## 2. ディレクトリ構成

```
src/agent/
├── model/
│   └── config.ts               # [Model] env 集約・OpenAI client 生成
├── tools/
│   ├── schemas.ts              # [Tools] vertex_search / mistore_events / web_search の JSON Schema
│   ├── vertex-search.ts        # [Tools] vertex_search の実行ハンドラ
│   ├── mistore-events.ts       # [Tools] mistore_events（公式 events.json 取得・正規化）
│   ├── web-search.ts           # [Tools] web_search（Custom Search + URL 本文抜粋）
│   ├── registry.ts             # [Tools] name → handler の Map + executeToolCall
│   └── index.ts                # [Tools] 公開 API・createDefaultRegistry
├── guardrails/
│   ├── types.ts                # [Guardrails] Input/Output/Tool 3 型定義
│   ├── output.ts               # [Guardrails] URL ドメイン・内部リーク検知
│   └── index.ts                # [Guardrails] runOutputGuardrails・デフォルトセット
├── instructions/               # [Instructions] システムプロンプト（9 セクション + index.ts で結合）
├── loop.ts                     # [Orchestration] ツールループ実行
├── observability.ts            # [Observability] 構造化トレースイベント
├── types.ts                    # 共通型 (AgentInput, AgentResult, buildModelInput)
├── run-agent.ts                # エントリポイント（薄いファサード）
└── index.ts                    # 公開 API (runAgent のみ)
```

### OpenAI フレームワークとの対応

| OpenAI フレームワーク要素 | 対応ファイル |
|--------------------------|-------------|
| **Model** | `model/config.ts` |
| **Tools** | `tools/schemas.ts`, `tools/vertex-search.ts`, `tools/mistore-events.ts`, `tools/web-search.ts`, `tools/registry.ts`, `tools/index.ts` |
| **Instructions** | `instructions/index.ts`（各セクションは `instructions/*.ts`） |
| **Guardrails** | `guardrails/types.ts`, `guardrails/output.ts` |

---

## 3. コンポーネント責務

| ファイル | 責務 | 依存先 |
|----------|------|--------|
| `model/config.ts` | env パース集約・OpenAI client 生成 | `openai` |
| `tools/schemas.ts` | `vertex_search` / `mistore_events` / `web_search` の FunctionTool 定義 | なし |
| `tools/vertex-search.ts` | Vertex AI Search の呼び出しと結果正規化 | `src/vertex-ai/search.ts` |
| `tools/mistore-events.ts` | 公式 `events.json` の取得・開催中フィルタ・正規化（参照欄 `collectedSources` にはマージしない） | なし（HTTP GET のみ） |
| `tools/web-search.ts` | Custom Search API・ヒット URL の `fetch`・本文抜粋（`collectedSources` に `NormalizedSearchHit` をマージ） | なし（外部 HTTP API） |
| `tools/registry.ts` | ToolHandler 型・ToolRegistry・executeToolCall | なし |
| `tools/index.ts` | `TOOL_SCHEMAS`・`createDefaultRegistry` の公開 | `schemas`, `registry`, 各ハンドラ |
| `instructions/index.ts` | 9 セクションを `---` 区切りで結合し `SYSTEM_INSTRUCTIONS` を export | `instructions/*.ts` |
| `guardrails/types.ts` | GuardrailResult・3 型のインターフェース定義 | なし |
| `guardrails/output.ts` | URL ドメイン制限・内部情報リーク検知 | なし |
| `loop.ts` | OpenAI ストリーム・ツールループ・assertResponseHealthy | `model/config.ts`, `tools/registry.ts`, `observability.ts` |
| `observability.ts` | TraceEvent 型・createTracer | なし |
| `types.ts` | AgentInput・AgentResult・buildModelInput・sanitizeHistory | `src/vertex-ai/types.ts` |
| `run-agent.ts` | ファサード: 各コンポーネントを組み立てて executeLoop を呼ぶ | 全上記ファイル |
| `index.ts` | 公開 API（`runAgent`, `AgentInput`, `AgentResult` のみ） | `run-agent.ts`, `types.ts` |

---

## 4. エージェントフロー

```mermaid
sequenceDiagram
    participant Route as route.ts
    participant Facade as runAgent (run-agent.ts)
    participant Loop as executeLoop (loop.ts)
    participant Registry as ToolRegistry
    participant Search as Vertex AI Search
    participant Mistore as mistore events.json
    participant WebSearch as Custom Search + fetch
    participant Guardrails as runOutputGuardrails

    Route->>Facade: runAgent({ userMessage, history, signal, onTextDelta })
    Facade->>Facade: loadModelConfig() / createClient()
    Facade->>Facade: buildModelInput() — 履歴サニタイズ + 上限切り詰め
    Facade->>Loop: executeLoop(...)

    Loop->>Loop: onTrace(loop_start)
    Loop->>Loop: streamResponseRound() — instructions + tools + input

    alt テキストのみ（検索不要）
        Loop-->>Route: onTextDelta → SSE
        Loop-->>Facade: { text, sources }
    else function_call: vertex_search
        Loop->>Registry: executeToolCall(registry, call, context)
        Registry->>Search: searchSupportDocs({ query })
        Search-->>Registry: NormalizedSearchHit[]
        Registry-->>Loop: function_call_output
        Loop->>Loop: streamResponseRound() — previous_response_id で継続
        Loop-->>Route: onTextDelta → SSE
        Loop-->>Facade: { text, sources }
    else function_call: mistore_events
        Loop->>Registry: executeToolCall(registry, call, context)
        Registry->>Mistore: fetch(events.json) → 正規化
        Mistore-->>Registry: NormalizedMistoreEvent[]
        Registry-->>Loop: function_call_output
        Loop->>Loop: streamResponseRound() — previous_response_id で継続
        Loop-->>Route: onTextDelta → SSE
        Loop-->>Facade: { text, sources }
    else function_call: web_search
        Loop->>Registry: executeToolCall(registry, call, context)
        Registry->>WebSearch: Custom Search → fetch URLs → 抜粋
        WebSearch-->>Registry: hits (+ content)
        Registry-->>Loop: function_call_output
        Loop->>Loop: streamResponseRound() — previous_response_id で継続
        Loop-->>Route: onTextDelta → SSE
        Loop-->>Facade: { text, sources }
    end

    Facade->>Guardrails: runOutputGuardrails(text, ...) — ログのみ
    Facade-->>Route: AgentResult
```

---

## 5. ツールループ詳細

```mermaid
flowchart TD
    Start[buildModelInput] --> Trace[onTrace: loop_start]
    Trace --> First[streamResponseRound — round 0]
    First --> HasCall{function_call あり?}
    HasCall -->|No| Done[return text + sources]
    HasCall -->|Yes| Exec[executeToolCall via ToolRegistry]
    Exec --> Dispatch{registry.get 成功?}
    Dispatch -->|Yes| Pick{which_tool}
    Pick -->|vertex_search| Handler[vertexSearchHandler → searchSupportDocs]
    Pick -->|mistore_events| MistoreH[mistoreEventsHandler → events.json]
    Pick -->|web_search| WebH[webSearchHandler → Custom Search + fetch]
    Dispatch -->|No| Unknown[error: unknown_tool]
    Handler --> Output[function_call_output JSON]
    MistoreH --> Output
    WebH --> Output
    Unknown --> Output
    Output --> Guard{rounds < maxRounds?}
    Guard -->|Yes| Next[streamResponseRound — previous_response_id]
    Next --> HasCall
    Guard -->|No| Exceed[loopConfig.exceededMessage を返す]
```

### パラメータ

| 定数 | 値 | 説明 |
|------|----|------|
| `DEFAULT_LOOP_CONFIG.maxRounds` | 8 | ツールループの最大ラウンド数 |
| `DEFAULT_CHAT_HISTORY_MAX_MESSAGES` | 30 | 履歴の最大メッセージ数（env で上書き可） |
| `DEFAULT_MAX_OUTPUT_TOKENS` | 1024 | LLM 出力の最大トークン数（env で上書き可） |
| `DEFAULT_TEMPERATURE` | 0.3 | 問い合わせ対応のため低めに固定 |

### ツール出力フォーマット

モデルに返す `function_call_output` は以下のいずれか:

```jsonc
// 正常: 検索結果あり
{ "hits": [{ "title": "...", "url": "...", "snippet": "...", "score": 0.85 }] }

// 正常: 0 件
{ "hits": [] }

// 異常: 検索基盤障害
{ "error": "search_failed", "message": "Search could not be completed." }

// 異常: 引数不正
{ "error": "invalid_arguments", "message": "Missing or invalid query." }

// 異常: 未登録ツール
{ "error": "unknown_tool", "name": "...", "message": "This tool is not available." }

// mistore_events — 正常: 開催中イベント（0 件も正常）
{ "events": [{ "title": "...", "floor": "...", "startDate": "...", "endDate": "...", "url": "...", "description": "..." }] }

// mistore_events — 異常: 取得失敗
{ "error": "fetch_failed" }

// web_search — 正常: ヒット（各要素に page 本文抜粋 `content` を含みうる）
{ "hits": [{ "title": "...", "url": "...", "snippet": "...", "content": "..." }] }

// web_search — 異常: API 未設定・HTTP 失敗など（`vertex_search` と同様に search_failed を返しうる）
{ "error": "search_failed", "message": "..." }
```

---

## 6. Guardrails

OpenAI Agents SDK の 3 型ガードレールパターンに対応している。

| 型 | ファイル | 現状 |
|----|----------|------|
| Input | `guardrails/types.ts`（定義のみ） | 未実装（将来拡張ポイント） |
| Output | `guardrails/output.ts` | `urlDomainGuardrail`, `internalLeakGuardrail` 実装済み |
| Tool | `guardrails/types.ts`（定義のみ） | 未実装（将来拡張ポイント） |

**現フェーズの方針**: 出力ガードレールは **ログ出力のみ**（ブロックしない）。
`pass: false` 時に `console.warn` + `onTrace(guardrail_check)` を発火する。

### 出力ガードレール

| 名前 | ルール |
|------|--------|
| `url_domain_restriction` | `isetan.mistore.jp`, `www.isetan.mistore.jp`, `www.mistore.jp`, `mistore.jp`, `mi-journey.jp` 以外の URL を検出 |
| `internal_leak_detection` | スタックトレース・エラーメッセージ・環境変数名のリーク検出 |

---

## 7. Observability

`observability.ts` の `createTracer()` が返す関数を `executeLoop` の `onTrace` に渡す。

| TraceEvent | 発火タイミング |
|------------|--------------|
| `loop_start` | ループ開始時 |
| `model_call` | OpenAI API 呼び出し直前（round 番号付き） |
| `tool_call` | executeToolCall 呼び出し直前 |
| `tool_result` | executeToolCall 完了後（durationMs 付き） |
| `loop_end` | ループ正常終了時 |
| `loop_error` | ループ内エラー時 |
| `guardrail_check` | ガードレール検査後 |

- **開発環境**: `console.log("[trace]", JSON.stringify(event))` で出力
- **本番環境**: ノーオペレーション（将来 OpenTelemetry 等に差し替え可能）

`tool_result` の `hitCount` は `loop.ts` がツール出力 JSON の `hits` 配列長からのみ設定する。
`mistore_events` は `events` を返すため、成功時でも `hitCount` は `undefined` になりうる（`error` の有無で失敗判定は可能）。
`web_search` は成功時 `hits` を返すため、`vertex_search` と同様に `hitCount` が付く場合がある。

---

## 8. システムプロンプト設計

`instructions/index.ts` が 9 つのセクションを `---` 区切りで結合し `SYSTEM_INSTRUCTIONS` を export する。
各セクションは `instructions/*.ts` の独立した `const` で、変更差分を局所化する。

| セクション | 内容 |
|------------|------|
| `ROLE` | 伊勢丹新宿店の案内スタッフとしての人格 |
| `RESPONSE_POLICY` | チャット完結・3-5 文・敬語 |
| `QUESTION_CLASSIFICATION` | 3 パターン分類 + 聞き返しルール |
| `SEARCH_GUIDELINES` | `vertex_search` / `mistore_events` / `web_search` の使い分け・検索判断・クエリ組み立て・同義語 |
| `CONTEXT_RESOLUTION` | フォローアップの文脈補完 |
| `ANSWER_RULES` | 回答の組み立て 5 原則 |
| `TOOL_OUTPUT` | ツール出力の解釈 + 3 段階フォールバック |
| `FEW_SHOT` | 回答例 3 件 |
| `PROHIBITIONS` | 禁止事項 + URL/電話番号ガードレール（Instructions 側） |

---

## 9. 履歴管理

```mermaid
flowchart LR
    UIMessages["useChat の messages[]"] --> Parse["uiMessagesToAgentInput()<br/>最後の user を userMessage に分離"]
    Parse --> Build["buildModelInput()"]
    Build --> Sanitize["sanitizeHistory()<br/>user/assistant のみ残す"]
    Sanitize --> Trim["末尾 N 件に切り詰め<br/>CHAT_HISTORY_MAX_MESSAGES"]
    Trim --> Input["ResponseInput として OpenAI に送信"]
```

- `useChat` が送る `UIMessage[]` から最後の `user` メッセージを `userMessage` として分離
- それより前の `user` / `assistant` メッセージを `history` として抽出
- `buildModelInput()` で末尾 `CHAT_HISTORY_MAX_MESSAGES`（既定 30）件に切り詰め
- `system` ロールのメッセージは除外（instructions は別途 `instructions` パラメータで渡す）

---

## 10. エラーハンドリング

| 事象 | エージェント側の処理 | ユーザーへの見え方 |
|------|---------------------|-------------------|
| Vertex 検索失敗 | `search_failed` をツール出力として返す | instructions に従い「検索ができない状態です」と案内 |
| 検索 0 件 | `{ "hits": [] }` をツール出力として返す | 3 段階フォールバック（再検索 → 案内先マップ → 次のアクション） |
| mistore 取得失敗 | `fetch_failed` をツール出力として返す | instructions に従い催物場インフォメーション等へ案内 |
| mistore 開催中 0 件 | `{ "events": [] }` をツール出力として返す | 現在開催中の催事なしとして回答（正常系） |
| `web_search` 失敗 / 未設定 | `search_failed` 等をツール出力として返す | instructions / `TOOL_OUTPUT` に従い案内 |
| `web_search` 0 件 | `{ "hits": [] }` をツール出力として返す | ヒットなしとして回答（正常系） |
| OpenAI レスポンス失敗 | `assertResponseHealthy()` で throw | route.ts が SSE で汎用エラーメッセージを送出 |
| ツールループ上限超過 | `output_text` があればそれを返す。なければ定型文 | 「処理が長くなりすぎたため…」 |
| リクエストタイムアウト | AbortSignal による中断 | route.ts が SSE でタイムアウトメッセージを送出 |
| 不明なツール呼び出し | `unknown_tool` エラーをツール出力として返す | モデルが別の手段で回答を試みる |
| ガードレール違反 | `console.warn` + `onTrace(guardrail_check)` | ブロックしない（ログのみ） |

---

## 11. 環境変数

| 変数 | 既定値 | 説明 |
|------|--------|------|
| `OPENAI_API_KEY` | (必須) | OpenAI API キー |
| `OPENAI_MODEL` | (必須) | 使用するモデル ID |
| `OPENAI_MAX_OUTPUT_TOKENS` | `1024` | LLM 出力の最大トークン数 |
| `CHAT_HISTORY_MAX_MESSAGES` | `30` | 履歴として渡すメッセージ数上限 |

Vertex 関連の環境変数は [`src/vertex-ai/`](../vertex-ai/) を参照。`web_search` 用は `GOOGLE_CUSTOM_SEARCH_API_KEY` / `GOOGLE_CUSTOM_SEARCH_ENGINE_ID`（`.env.local.example` 参照）。

---

## 12. 拡張ポイント

| 拡張 | 変更箇所 | 備考 |
|------|----------|------|
| ツール追加 | `tools/schemas.ts` にスキーマ追加、`tools/` に新ハンドラ作成、`tools/index.ts` の `createDefaultRegistry` にエントリ追加 | `loop.ts` は変更不要 |
| Guardrails 強化 | `guardrails/output.ts` にルール追加 / `guardrails/index.ts` の `DEFAULT_OUTPUT_GUARDRAILS` を更新 | LLM ベースへの切り替えも同一インターフェースで対応可 |
| プロンプト調整 | `instructions/*.ts` の該当セクション | セクション単位で差分が閉じる設計 |
| 履歴上限変更 | 環境変数 `CHAT_HISTORY_MAX_MESSAGES` | コード変更不要 |
| 出力長変更 | 環境変数 `OPENAI_MAX_OUTPUT_TOKENS` | コード変更不要 |
| Observability 強化 | `observability.ts` の `createTracer` を OTel Exporter 等に差し替え | TraceEvent 型は維持 |
