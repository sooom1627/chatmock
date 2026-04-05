# プロジェクト概要・意思決定（annotation 付き）

実装の一次ハンドブックは [`AGENTS.md`](../AGENTS.md)。本書は **背景・目的・プロダクト判断** を補足する。

<!-- annotation: 読み手 = 人間 PM / 新メンバー / コンテキストが必要なレビュアー。Cursor は AGENTS.md を優先すればよい。 -->

---

## 目的

<!-- annotation: 「なぜこのリポジトリがあるか」を会話なしで伝えるブロック -->

### 何を作るか

OpenAI ベースの**カスタマーサポート向けチャットエージェント**。必要時のみ **Vertex AI Search** でサポート記事・規約・製品ドキュメント等を検索し、根拠に基づいて回答する。

### 誰が使うか

エンドユーザー（カスタマーサポート利用者）。Next.js アプリの UI から利用する想定。

### 初期成功の定義

1. チャット UI から質問できる。
2. サーバは **SSE** で逐次応答する。
3. 通常の質問は OpenAI が直接答える。
4. 店舗・公式情報の確認には **`vertex_search`** や **`mistore_events`**、特定ページの本文確認が必要なときは **`web_search`** など、サーバ内ツールを使う。
5. ツール結果を根拠に回答する。
6. 見つからない場合は**確認できなかった旨を明示**する。

対象例: サポート記事、製品ドキュメント、規約・ポリシー、FAQ。

<!-- annotation: 成功定義は「リリース判定」に使う。AGENTS.md には同内容を技術チェックリストに圧縮して書いている。 -->

---

## 確定した意思決定（要約表）

<!-- annotation: 表は scannable。長い理由は次節へ -->

| 判断 | 内容 |
|------|------|
| Agent Builder hosted workflow | **中核にしない** |
| 実行基盤 | **Next.js 単体**で agent + Vertex 呼び出しを完結 |
| UI | **Vercel AI SDK `useChat`** |
| 通信 | **SSE** |
| Vertex | **Next.js サーバ内ツール**。別中継サーバ・独立 MCP は作らない |
| Agent Builder Customer Service テンプレ | **instructions の参考**に留める（hosted 採用ではない） |

### 一文方針

**Next.js を単一実行基盤とし、UI は `useChat`、通信は SSE、推論は OpenAI、根拠取得は同一サーバ内の function tools（`vertex_search` で Vertex AI Search、`mistore_events` で公式イベント、`web_search` で Custom Search 等）で行う。**

---

## なぜこの構成か（採用理由）

<!-- annotation: ステークホルダー向けの説明。AGENTS.md には技術的「不変条件」としてだけ残す -->

1. **別ホストを増やさない**成立 — 最大制約との整合。
2. **Function calling** とアプリ側ツール実行がそのまま合う。
3. **SSE 必須**に素直。
4. **UI 工数**を `useChat` で削減。
5. サーバ内に **`mistore_events`**・**`web_search`** など追加ツールを足しやすい（いずれも専用中継ホストなし）。

---

## 採用しなかった構成

<!-- annotation: 「なぜやらないか」の記録。再提案時に参照 -->

| 案 | 理由 |
|----|------|
| Agent Builder hosted + external tool / MCP | 外部実行面と別ホスト圧。hosted 維持コスト。 |
| Vertex 専用の別デプロイ中継 | 明示的に避けたい。運用増。 |
| チャット UI 自前 | 要件上ライブラリ利用。ストリーム状態を自前で持ちたくない。 |
| 初期から複数ツール・複数エージェント | 切り分け困難。初期過剰。 |

---

## システム境界（概念）

<!-- annotation: AGENTS.md の表と二重だが、こちらはビジネス語彙多め -->

- **OpenAI**: 会話、ツール選択、最終回答。`vertex_search` / `mistore_events` / `web_search` は function tool。
- **Next.js**: UI + BFF。`/api/chat` で SSE。
- **Vertex AI Search**: FAQ・記事・規約・ドキュメント検索。
- **Vercel AI SDK**: メッセージ状態とストリーミング表示。

データフローは `AGENTS.md` の ASCII 図を正とする。

---

## 実装・スコープの考え方

### 含める（初期）

- 1 UI / 1 API route / サーバ内の複数 function tool（Vertex 検索・公式イベント・必要時 Web）。
- 最初から **streaming（SSE）**。
- 検索が必要なときだけ Vertex。
- 検索結果にないことは**断定させない**。0 件は**正常系**。
- ロジックは `src/agent` / `src/vertex-ai` へ。結果は**正規化**してから LLM へ。

### 含めない（初期）

ツール数・ルーティングがさらに複雑化した本番運用、マルチエージェント、高度 citation、管理画面、監査 UI、複雑なツールポリシー、human approval、独立評価基盤、別検索との併用、マルチテナント。

### 追加機能

`AGENTS.md` の「初期スコープ外」と矛盾する場合は、**overview と AGENTS の両方を更新**してから実装する。

<!-- annotation: 「annotation 使用」の要請に沿い、運用ルールもコメントで隔離 -->

---

## 運用制約（プロダクト言い換え）

1. Vertex のための**別ホストを持たない**。
2. **SSE 必須**。
3. **UI はライブラリ**（`useChat`）。
4. Vertex は**呼び出しを簡素**に（同一アプリ内ツール）。

---

## エージェント振る舞い（プロダクト）

<!-- annotation: 実装は `src/agent/instructions.ts`。ここはレビュー・ライター向けの方針 -->

### ロール

カスタマーサポート担当。明確・簡潔。**不明は不明**。**ツールにない事実を補完しない**。

### ツールを使う（概要）

- **`vertex_search`**: 規約・返品・ポリシー、仕様・手順、記事・ドキュメント、FAQ など**公式ドキュメント上の事実確認**が要るとき。
- **`mistore_events`**: 新宿店で**現在開催中のイベント・催事**の有無・フロア・期間を答えるとき。
- **`web_search`**: **特定 URL の本文レベル**の確認や、Vertex に無い公開ページの裏取りが必要なとき（乱用しない前提。実装は `instructions` を正とする）。

### ツールを使わない

雑談、検索不要の定型、主観・言い換えのみ。

### 回答

可能なら**根拠 URL**。曖昧さは曖昧と伝える。**確認できないことは断定しない**。

Agent Builder の Customer Service テンプレは**設計と文面の参考**。hosted ワークフローは採用しない。

---

## エラーハンドリング（ユーザー文言の方針）

<!-- annotation: AGENTS.md は「技術振る舞い」、ここは「ユーザー体験の意図」 -->

| 状況 | 方針 |
|------|------|
| Vertex / `web_search` 失敗 | 「検索結果を確認できなかった」等。内部ログに詳細。 |
| 0 件（Vertex / Web） | 正常。「該当情報を確認できなかった」。 |
| OpenAI 失敗 | 汎用メッセージ。技術詳細を出しすぎない。 |
| 長文ヒット | 上位のみ要約・正規化。HTML ノイズ除去。 |

---

## 将来の拡張候補（初期は入れない）

ローカル FAQ ストア、observability 本番配線、evaluation、citation 強化、会話メモリ最適化、instructions 多言語、さらなる function tool の追加。

---

## 避けること

- hosted workflow と self-hosted の**初期混在**。
- UI に先に時間を取られすぎる。
- Vertex 専用の**別サービス**増設。
- 弱い検索結果でも**断定**させる。
- 初手からの**過度な抽象化**。

---

## 直近の着手順（参考）

詳細な **エピック → ストーリー → タスク** は [`scrum/README.md`](./scrum/README.md) を正とする。

1. 依存は `package.json` 参照（`openai`, `ai`, `@ai-sdk/react`, `@ai-sdk/openai`, `google-auth-library`, `@google-cloud/discoveryengine` 等）。
2. UI はスクラム E02 / E06 に従い、`ChatWindow` / `ChatInput` / `MessageList` を優先。
3. マイルストーン順（E06: M1→M3→M4→M5）で `/api/chat`、OpenAI、**実 Vertex** による `vertex_search`、履歴・エラー仕上げ（ダミー Vertex は採用しない。詳細は [`story-m2-dummy-vertex-tool.md`](./scrum/epics/06-delivery-milestones/story-m2-dummy-vertex-tool.md)）。

実装済みフェーズはスキップ。

---

## annotation の使い方（本書の約束）

- 本文はそのまま読める。
- `<!-- annotation: ... -->` は **補足・読み手・運用メモ**用。Markdown レンダラによっては非表示。
- 仕様の正は **`AGENTS.md` とソースコード**。
