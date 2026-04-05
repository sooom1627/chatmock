# スクラムバックログ（垂直分割）

本ディレクトリは **エピック → ストーリー → タスク** で実装手順を整理したものです。各ストーリーは可能な限り **縦にスライス**（UI〜API〜必要ならツールまで一塊で価値が出る単位）を意図しています。

| 階層 |  meaning |
|------|----------|
| **エピック** | テーマ単位のまとまり（リリースやマイルストーンの塊） |
| **ストーリー** | 検証可能な成果（デモ・受け入れ基準あり） |
| **タスク** | 実装・作業のチェックリスト |

## エピック一覧

| ID | ディレクトリ | 要約 |
|----|--------------|------|
| E01 | [`epics/01-foundation`](./epics/01-foundation/) | ディレクトリ scaffold と環境変数（**完了**・[`epic.md`](./epics/01-foundation/epic.md) 参照） |
| E02 | [`epics/02-minimal-ui`](./epics/02-minimal-ui/) | 最低限チャット UI（当初非ストリーミング → **E06-M5** で SSE / `useChat`） |
| E03 | [`epics/03-agent-core`](./epics/03-agent-core/) | instructions と単一ツール定義 |
| E04 | [`epics/04-vertex-server`](./epics/04-vertex-server/) | Google 認証と Vertex AI Search 呼び出し |
| E05 | [`epics/05-api-chat`](./epics/05-api-chat/) | `/api/chat` のオーケストレーション |
| E06 | [`epics/06-delivery-milestones`](./epics/06-delivery-milestones/) | 段階的マイルストーンと仕上げ（**Vertex ダミー経路は採用しない**・[`epic.md`](./epics/06-delivery-milestones/epic.md)） |

## プロジェクトルートについて

手順中の `my-support-agent/` は **本リポジトリ `chatmock/` のルート** と読み替える。

## 関連ドキュメント

- [`../project-overview.md`](../project-overview.md) — プロダクト概要・意思決定
- [`../architecture/directory-layout.md`](../architecture/directory-layout.md) — **feature / agent / vertex-ai** のディレクトリ方針と接合点
- [`../../AGENTS.md`](../../AGENTS.md) — 技術スタック・不変条件
