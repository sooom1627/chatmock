# E01 — ディレクトリ scaffold と環境設定

## 状態

**完了**（リポジトリ実装とドキュメントを同期済み）。

- ストーリー: [E01-S01](./story-01-directory-scaffold.md) · [E01-S02](./story-02-environment-variables.md)
- リポジトリ: [`.env.local.example`](../../../../.env.local.example)、[`README.md`](../../../../README.md)（セットアップ）、[`directory-layout.md`](../../../architecture/directory-layout.md) との整合

## ゴール

最初から **責務を分離**したディレクトリを置き、後続の web search / FAQ / observability 追加でも構造が崩れにくい土台を作る。

## 垂直スライスの位置づけ

本エピックは主に **基盤**（ユーザー価値単体は薄い）だが、ストーリーごとに「パスが揃い、ドキュメント上の役割が固定される」状態までを完了とする。

## ストーリー

| ID | ファイル | 概要 |
|----|----------|------|
| E01-S01 | [`story-01-directory-scaffold.md`](./story-01-directory-scaffold.md) | ディレクトリとファイルの最小 scaffold |
| E01-S02 | [`story-02-environment-variables.md`](./story-02-environment-variables.md) | `.env.local` と必要キー |

## スコープ外

- ストリーミング、本番 Vertex 接続、凝った UI（E02 以降）。
