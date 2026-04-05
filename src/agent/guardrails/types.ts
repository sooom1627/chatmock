/** ガードレール検査の結果。 */
export type GuardrailResult = { pass: true } | { pass: false; reason: string };

/**
 * OpenAI Agents SDK の 3 型ガードレールに対応する型定義。
 *
 * - InputGuardrail  : ユーザー入力を検査する（スパム・プロンプトインジェクション等）
 * - OutputGuardrail : モデル出力を検査する（ドメイン逸脱・内部情報リーク等）
 * - ToolGuardrail   : ツール呼び出しを検査する（禁止クエリ・引数バリデーション等）
 */
export type InputGuardrail = {
  name: string;
  execute: (input: string) => GuardrailResult;
};

export type OutputGuardrail = {
  name: string;
  execute: (output: string) => GuardrailResult;
};

export type ToolGuardrail = {
  name: string;
  execute: (toolName: string, args: string) => GuardrailResult;
};
