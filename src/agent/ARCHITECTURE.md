# Agent 設計ドキュメント

本ドキュメントは `src/agent/` 配下のエージェント設計を記述する。
プロジェクト全体のアーキテクチャは [`AGENTS.md`](../../AGENTS.md) を参照。

---

## 1. 概要

伊勢丹新宿店の問い合わせ対応チャットボットのバックエンドエージェント。
OpenAI Responses API を用いた **単一エージェント + ツールループ** 構成で、
社内ドキュメント検索（Vertex AI Search）を組み合わせて事実に基づいた回答を生成する。

### 設計原則

- **チャット完結**: Web ページへの誘導ではなく、チャット内で質問を解決する
- **事実ベース**: 回答は検索結果に基づき、推測・ハルシネーションを排除する
- **最小往復**: 不要なツール呼び出しを避け、応答速度を優先する

---

## 2. エージェントフロー

```mermaid
sequenceDiagram
    participant Route as route.ts
    participant Agent as runAgent
    participant LLM as OpenAI Responses API
    participant Search as Vertex AI Search

    Route->>Agent: runAgent({ userMessage, history, signal, onTextDelta })
    Agent->>Agent: buildModelInput()<br/>履歴サニタイズ + 上限切り詰め

    Agent->>LLM: responses.stream()<br/>instructions + tools + input
    Note right of LLM: temperature: 0.3<br/>max_output_tokens: 1024

    alt テキストのみ（検索不要な質問）
        LLM-->>Agent: output_text (delta)
        Agent-->>Route: onTextDelta → SSE
    else function_call: vertex_search
        LLM-->>Agent: function_call({ query })
        Agent->>Search: searchSupportDocs({ query })
        Note right of Search: queryExpansionSpec: AUTO<br/>spellCorrectionSpec: AUTO
        Search-->>Agent: NormalizedSearchHit[]
        Agent->>LLM: function_call_output + previous_response_id
        Note over Agent,LLM: ツールループ（最大 8 ラウンド）
        LLM-->>Agent: output_text (delta)
        Agent-->>Route: onTextDelta → SSE
    end

    Agent-->>Route: { text }
```

---

## 3. ファイル構成と責務

```
src/agent/
├── run-agent.ts      # ツールループ制御・OpenAI 呼び出し
├── instructions.ts   # システムプロンプト（9 セクション構成）
├── tools.ts          # ツール定義（vertex_search の JSON Schema）
└── index.ts          # 公開 API の re-export
```

| ファイル | 責務 | 依存先 |
|----------|------|--------|
| `run-agent.ts` | エージェントのエントリポイント。履歴組み立て、OpenAI ストリーム、ツール実行ループ、エラーハンドリング | `instructions.ts`, `tools.ts`, `src/vertex-ai/search.ts` |
| `instructions.ts` | システムプロンプトの定義。セクション分割で差分を局所化 | なし |
| `tools.ts` | `vertex_search` の OpenAI Function Tool 定義（`strict: true`） | なし |
| `index.ts` | `runAgent`, `SYSTEM_INSTRUCTIONS`, `TOOLS` の re-export | 上記 3 ファイル |

---

## 4. ツールループの詳細

```mermaid
flowchart TD
    Start[buildModelInput] --> First[streamResponseRound 1st]
    First --> HasCall{function_call あり?}
    HasCall -->|No| Done[return text]
    HasCall -->|Yes| Exec[toolOutputForCall]
    Exec --> Dispatch{ツール名}
    Dispatch -->|vertex_search| Vertex[runVertexSearchOutput<br/>→ searchSupportDocs]
    Dispatch -->|unknown| Unknown[error: unknown_tool]
    Vertex --> Output[function_call_output JSON]
    Unknown --> Output
    Output --> Guard{rounds < 8?}
    Guard -->|Yes| Next[streamResponseRound<br/>previous_response_id で継続]
    Next --> HasCall
    Guard -->|No| Exceed[上限超過メッセージを返す]
```

### 定数・パラメータ

| 定数 | 値 | 説明 |
|------|----|------|
| `MAX_TOOL_ROUNDS` | 8 | ツールループの最大ラウンド数 |
| `DEFAULT_CHAT_HISTORY_MAX_MESSAGES` | 30 | 履歴の最大メッセージ数（env で上書き可） |
| `DEFAULT_MAX_OUTPUT_TOKENS` | 1024 | LLM 出力の最大トークン数（env で上書き可） |
| `temperature` | 0.3 | 問い合わせ対応のため低めに固定 |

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
```

---

## 5. システムプロンプト設計

`instructions.ts` は 9 つのセクションを `---` 区切りで結合する。
各セクションは独立した `const` で、変更差分を局所化する。

```mermaid
graph TD
    subgraph promptStructure [SYSTEM_INSTRUCTIONS]
        direction TB
        S1["ROLE<br/>伊勢丹新宿店の案内スタッフとしての人格"]
        S2["RESPONSE_POLICY<br/>チャット完結・3-5 文・敬語"]
        S3["QUESTION_CLASSIFICATION<br/>3 パターン分類 + 聞き返しルール"]
        S4["SEARCH_GUIDELINES<br/>検索判断・クエリ組み立て・同義語"]
        S5["CONTEXT_RESOLUTION<br/>フォローアップの文脈補完"]
        S6["ANSWER_RULES<br/>回答の組み立て 5 原則"]
        S7["TOOL_OUTPUT<br/>ツール出力の解釈 + 3 段階フォールバック"]
        S8["FEW_SHOT<br/>回答例 3 件"]
        S9["PROHIBITIONS<br/>禁止事項 + URL/電話番号ガードレール"]
        S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> S8 --> S9
    end
```

### 各セクションの要点

#### ROLE
- 伊勢丹新宿店の案内スタッフとして振る舞う

#### RESPONSE_POLICY
- チャット完結を最優先（ページ誘導は最終手段）
- 3〜5 文 + 箇条書きに収める
- です・ます調の敬語

#### QUESTION_CLASSIFICATION
- 質問を 3 パターンに分類:  **いつ・どこで** / **どのように** / **できる・できない**
- 聞き返しは 1 回まで（単語のみ等で意図が複数に分かれる場合のみ）
- フォローアップ質問は会話履歴から意図を補完し、聞き返さずに検索へ

#### SEARCH_GUIDELINES
- 事実確認が必要な質問では必ず検索
- クエリはキーワード抽出して再構成（ユーザー文をそのまま使わない）
- 同義語マッピング（トイレ/お化粧室、赤ちゃん/ベビー 等 9 組）を活用
- 有用な結果が得られなければ最大 2〜3 回リトライ

#### CONTEXT_RESOLUTION
- 指示語・省略（「それ」「料金は？」）は直前の会話から対象を補完
- 補完できなければ聞き返しルールに従う

#### ANSWER_RULES
- snippet のコピペ禁止 → 要約・統合して自然な文に
- 矛盾があれば正直に伝える
- 末尾に参照 URL をまとめて掲載
- 確認できない情報は「公式情報では確認できませんでした」と明示

#### TOOL_OUTPUT
- `search_failed` → ユーザー向け障害メッセージ（内部情報は非表示）
- 0 件時の 3 段階フォールバック:
  1. クエリを変えて再検索（最大 1 回）
  2. カテゴリ別案内先マップから該当窓口を提示
  3. 必ず「次のアクション」を添えて終わる

#### FEW_SHOT
- 例 1: いつ・どこで（授乳室の場所）
- 例 2: 聞き返し（「化粧品」に対する選択肢提示）
- 例 3: できる・できない（ペット同伴の可否）

#### PROHIBITIONS
- 価格・在庫の断定禁止、医療・法律助言禁止、競合比較禁止
- URL は検索結果由来のみ（ドメイン: `isetan.mistore.jp`, `mi-journey.jp`）
- 電話番号は検索結果 or カテゴリ別案内先マップ記載のもののみ

---

## 6. ツール定義

`tools.ts` で定義される OpenAI Function Tool。現在は 1 本のみ。

| 名前 | `vertex_search` |
|------|-----------------|
| strict | `true` |
| パラメータ | `query: string`（必須） |
| 実行先 | `src/vertex-ai/search.ts` → Discovery Engine v1 REST |
| 戻り値 | `NormalizedSearchHit[]`（title, url, snippet, score?） |

Vertex 側で `queryExpansionSpec: AUTO`（同義語展開）と `spellCorrectionSpec: AUTO`（タイポ補正）を有効化している。

---

## 7. 履歴管理

```mermaid
flowchart LR
    UIMessages["useChat の messages[]"] --> Parse["uiMessagesToAgentInput()<br/>最後の user を userMessage に分離"]
    Parse --> Build["buildModelInput()"]
    Build --> Sanitize["sanitizeHistory()<br/>user/assistant のみ残す"]
    Sanitize --> Trim["末尾 N 件に切り詰め<br/>CHAT_HISTORY_MAX_MESSAGES"]
    Trim --> Input["ResponseInput として<br/>OpenAI に送信"]
```

- `useChat` が送る `UIMessage[]` から最後の `user` メッセージを `userMessage` として分離
- それより前の `user` / `assistant` メッセージを `history` として抽出
- `buildModelInput()` で末尾 `CHAT_HISTORY_MAX_MESSAGES`（既定 30）件に切り詰め
- `system` ロールのメッセージは除外（instructions は別途 `instructions` パラメータで渡す）

---

## 8. エラーハンドリング

| 事象 | エージェント側の処理 | ユーザーへの見え方 |
|------|---------------------|-------------------|
| Vertex 検索失敗 | `search_failed` をツール出力として返す | instructions に従い「検索ができない状態です」と案内 |
| 検索 0 件 | `{ "hits": [] }` をツール出力として返す | 3 段階フォールバック（再検索 → 案内先マップ → 次のアクション） |
| OpenAI レスポンス失敗 | `assertResponseHealthy()` で throw | route.ts が SSE で汎用エラーメッセージを送出 |
| ツールループ上限超過 | `output_text` があればそれを返す。なければ定型文 | 「処理が長くなりすぎたため…」 |
| リクエストタイムアウト | AbortSignal による中断 | route.ts が SSE でタイムアウトメッセージを送出 |
| 不明なツール呼び出し | `unknown_tool` エラーをツール出力として返す | モデルが別の手段で回答を試みる |

---

## 9. 環境変数

| 変数 | 既定値 | 説明 |
|------|--------|------|
| `OPENAI_API_KEY` | (必須) | OpenAI API キー |
| `OPENAI_MODEL` | (必須) | 使用するモデル ID |
| `OPENAI_MAX_OUTPUT_TOKENS` | `1024` | LLM 出力の最大トークン数 |
| `CHAT_HISTORY_MAX_MESSAGES` | `30` | 履歴として渡すメッセージ数上限 |

Vertex 関連の環境変数は [`src/vertex-ai/`](../vertex-ai/) を参照。

---

## 10. 拡張ポイント

| 拡張 | 変更箇所 | 備考 |
|------|----------|------|
| ツール追加 | `tools.ts` にスキーマ追加、`run-agent.ts` の `toolOutputForCall` にハンドラ追加 | `MAX_TOOL_ROUNDS` の見直しも検討 |
| プロンプト調整 | `instructions.ts` の該当セクション | セクション単位で差分が閉じる設計 |
| 履歴上限変更 | 環境変数 `CHAT_HISTORY_MAX_MESSAGES` | コード変更不要 |
| 出力長変更 | 環境変数 `OPENAI_MAX_OUTPUT_TOKENS` | コード変更不要 |
| ストリーミング方式変更 | `streamResponseRound` + `route.ts` の SSE 書き込み | `onTextDelta` コールバックで疎結合 |
