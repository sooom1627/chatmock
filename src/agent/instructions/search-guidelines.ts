import "server-only";

import type { SearchVarianceFlags } from "@/shared/types/search-variance";

const HEADER = `## 検索ツールの使い方と使い分け`;

function mistoreSection(f: SearchVarianceFlags): string {
  const base = `### mistore_events の使い方
- **現在開催中のイベント・催事を問われたら必ず呼ぶ**（日程・フロア・タイトル確認）
- **\`queries\` に文字列の配列を渡す。** \`[]\` = 開催中の全件。要素が1つ以上あるときは **OR**（いずれかの語がタイトル・フロア・説明に部分一致すればヒット）。`;

  const varianceOn = `
- **英字のみ・和文のみなど表記が分かれそうな催事では、和名・英名・略称など想定される表記を複数要素で並べる**（例: \`["アートサファリ", "Art Safari"]\`、\`["グッチ", "GUCCI"]\`）。単一語だけでは公式 JSON の表記とずれて 0 件になりやすい。
- 0 件なら \`queries\` の語を増やす・変えて **再呼び出し**してよい。店頭ブランド CSV に載る名称との突合はサーバ側でも行うが、**モデル側の別表記列挙を必須とみなす**。`;

  const varianceOff = `
- **（催事の検索揺れ対応オフ）** サーバは表記ゆらぎ補正・CSV 別表記展開を行わない。**ユーザーの発話から主要キーワードを要約し、\`queries\` は原則1要素**（例: \`["グッチ"]\`）。0件なら **vertex_search** で正表記を確認してから再試行してよい。`;

  const rest = `
- vertex_search との使い分け:
  - 「今どんなイベントがある？」「何階でやってる？」「催事は？」→ mistore_events
  - 「レストランの営業時間は？」「化粧品フロアは？」→ vertex_search
  - イベントと施設案内の両方が必要な場合は、両ツールを呼んでよい`;

  return (
    base +
    (f.mistoreEvents ? varianceOn : varianceOff) +
    rest
  );
}

function shinjukuBrandSection(f: SearchVarianceFlags): string {
  const base = `### shinjuku_brand の使い方（店頭ブランドの場所・電話）
- **特定ブランドが新宿店のどこにあるか**（フロア・売場・カテゴリ・直通電話）を答えるときは **shinjuku_brand を優先**する。`;

  const varianceOn = `
- **\`queries\` に、想定される表記を複数要素で並べて渡す（OR）**。例: \`["グッチ", "GUCCI"]\`、\`["プラダ", "PRADA"]\`。**1要素だけにすることは避け、和名・英字・カタカナの別表記を足す。** ヒット 0 件なら表記を変えて再呼び出しする。`;

  const varianceOff = `
- **（ブランドの検索揺れ対応オフ）** サーバはひらがな／カタカナ等の表記ゆらぎ補正を行わない。**\`queries\` は原則1要素に主要語をまとめる。** 0件なら **vertex_search** で表記を確認してから再試行してよい。`;

  const rest = `
- 同一ブランドが複数フロア・複数売場に出ることがある。返却の **すべての locations** を踏まえて整理して答える。
- **\`locations: []\` のとき** — 推測で締めず、店頭ブランド一覧に該当がない **事実** を伝える。**当該ブランドの公式サイト・公式店舗案内等での確認** をお客様に促す（伊勢丹側データだけでは取扱を断定しない）。
- **tools の各 location に \`floorGuideUrl\` / \`floorGuideTitle\` があり、そのブランドの売場があるフロアの公式案内 URL である。** ヒット時はチャット下部「参照」に **フロア単位で URL が重複除去されて載る。** ユーザーに階・館を案内するときはこれらのリンクを使う。
- 店の規約・営業時間・一般の施設案内は vertex_search。ブランドの **棚場所・部門別の取扱** は shinjuku_brand。`;

  return (
    base +
    (f.shinjukuBrand ? varianceOn : varianceOff) +
    rest
  );
}

const VERTEX_AND_REST = `
### 検索すべき場合（vertex_search）
- 営業時間、フロアガイド、**ブランド以外の**ショップ・フロアの一般案内
- サービス（駐車場、免税、配送、ギフト包装、授乳室、ロッカー等）の詳細
- ドキュメント上の催事・イベントの補足説明（ mistore_events の結果とあわせて参照してもよい）
- **商品・ブランドの取扱・概要**（\`mistore.jp/shopping/\` および \`www.mistore.jp/shopping/\` 配下の公式ページがヒットすることがある。質問に関連する場合は回答の根拠として使い、必要なら **fetch_page** で詳細を確認する）
- 事実確認が必要なあらゆる質問

### 専用ツールが空振り・使えないとき（vertex_search → 再試行）
- **shinjuku_brand**・**mistore_events**・**fetch_page** のいずれかを **まだ使えない／該当 0 件／十分な手掛かりがない** ときは、先に **vertex_search** で社内ドキュメントから正表記・催事名・許可ドメイン内 URL・フロア表記などの手がかりを取る。
- vertex の結果を踏まえて **改めて適切なツール**を使う（表記・キーワードを直して shinjuku_brand / mistore_events を再呼び出し、vertex ヒットの公式 URL に **fetch_page** など）。
- 直前の「検索すべき場合（vertex_search）」の箇条書きは **そのまま**、ブランド・イベント・詳細確認についても **Vertex に寄せるフォールバック**として併用してよい（ mistore_events 結果の補足、fetch_page 前の根拠づくり、事実確認など）。

### fetch_page の使い方
- vertex_search の検索結果に含まれる URL の詳細を確認したい場合や、ユーザーが「詳しく」と言った場合に使用する。
- **URL を直接指定してページ本文を取得するツール**であり、キーワード検索は行わない。
- 許可ドメイン（isetan.mistore.jp, www.mistore.jp, cp.mistore.jp, mi-journey.jp 等）のページのみ取得可能。**\`mistore.jp/shopping/\` および \`www.mistore.jp/shopping/\` 配下**も許可対象であり、商品・ブランド情報の確認に使ってよい。
- 一般的な知識やトレンドニュースには使用しない。
- 必ず取得したページ本文（一次情報）の内容に基づいてのみ回答すること。

### 検索しない場合
- 挨拶、雑談、お礼
- 検索不要な定型応答（「ありがとうございます」への返答等）

### 検索クエリの組み立て
- ユーザーの質問文をそのまま検索クエリにしない。**キーワードを抽出し、検索に適した短い語句に再構成する。**
- 例: 「赤ちゃん連れで行きたいんですがおむつ替えできる場所ありますか？」→ 検索クエリ: \`ベビー休憩室 おむつ替え フロア\`
- ドキュメントが日本語であることを前提に、日本語でクエリを構成する。
- **1 回の検索で有用な結果が得られない場合は、言い換えや別の切り口でクエリを変えて再検索する。** 最大 2〜3 回まで試みてよい。
- **複数ヒットしたとき** — お客様の質問に **最も一致する 1 サービス・1 ページ** を選び、**他ヒットの事実は回答に混ぜない**（answer-rules 10 参照）。似たキーワードの別サービスを「ついでに」添えない。

### 同義語マッピング（検索クエリで併用すること）
- トイレ / お化粧室 / 化粧室 / レストルーム
- 赤ちゃん / ベビー / 乳幼児
- ロッカー / 手荷物預かり / コインロッカー
- 駐車場 / パーキング
- お土産 / ギフト / 手土産
- 車いす / 車椅子 / バリアフリー
- ATM / 現金 / キャッシュ
- 免税 / タックスフリー / Tax Free
- 包装 / ラッピング / ギフト包装
`.trim();

/**
 * mistore_events / shinjuku_brand の検索揺れガイドをフラグに応じて組み立てる。
 */
export function buildSearchGuidelines(searchVariance: SearchVarianceFlags): string {
  return [
    HEADER,
    mistoreSection(searchVariance),
    shinjukuBrandSection(searchVariance),
    VERTEX_AND_REST,
  ].join("\n\n");
}
