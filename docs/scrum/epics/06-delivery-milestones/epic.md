# E06 — 段階的マイルストーンと仕上げ

## ゴール

最初から全部を実装せず、**事故の少ない順**で動作確認する。各マイルストーンは **前段の成果を壊さず**次へ進める。

## 垂直スライス

各 **マイルストーン（M1〜M5）** は独立したストーリーとして定義する。優先順位は **M1 → M5**。

## ストーリー

| ID | ファイル | 概要 |
|----|----------|------|
| E06-M1 | [`story-m1-llm-only.md`](./story-m1-llm-only.md) | LLM だけで返答 |
| E06-M2 | [`story-m2-dummy-vertex-tool.md`](./story-m2-dummy-vertex-tool.md) | ~~ダミーツール~~ **採用しない**（参照用ストーリー） |
| E06-M3 | [`story-m3-real-vertex.md`](./story-m3-real-vertex.md) | 本物の Vertex AI Search（tool ループ検証はここで実施） |
| E06-M4 | [`story-m4-conversation-history.md`](./story-m4-conversation-history.md) | 直近数ターンの履歴 |
| E06-M5 | [`story-m5-ui-and-errors.md`](./story-m5-ui-and-errors.md) | UI・エラーハンドリング仕上げ |

## 依存関係（推奨）

```text
M1 → M3 → M4 → M5
```

（M2 ダミーはスコープ外。M1 の次は実 Vertex で tool 検証。）

## 関連

- ディレクトリ・ツール定義などの **タスク詳細**は E01〜E05 を参照。
