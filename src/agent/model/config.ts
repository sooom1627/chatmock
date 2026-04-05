import "server-only";

import OpenAI from "openai";

const DEFAULT_CHAT_HISTORY_MAX_MESSAGES = 30;
const DEFAULT_MAX_OUTPUT_TOKENS = 1024;
const DEFAULT_TEMPERATURE = 0.3;

export type ModelConfig = {
  apiKey: string;
  model: string;
  temperature: number;
  maxOutputTokens: number;
  maxHistoryMessages: number;
};

function parseIntEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === "") return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 1 ? n : fallback;
}

/**
 * 環境変数からエージェントのモデル設定を読み込む。
 * 必須変数が未設定の場合は throw する。
 */
export function loadModelConfig(): ModelConfig {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;

  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
  if (!model) throw new Error("OPENAI_MODEL is not set");

  return {
    apiKey,
    model,
    temperature: DEFAULT_TEMPERATURE,
    maxOutputTokens: parseIntEnv(
      "OPENAI_MAX_OUTPUT_TOKENS",
      DEFAULT_MAX_OUTPUT_TOKENS,
    ),
    maxHistoryMessages: parseIntEnv(
      "CHAT_HISTORY_MAX_MESSAGES",
      DEFAULT_CHAT_HISTORY_MAX_MESSAGES,
    ),
  };
}

export function createClient(config: ModelConfig): OpenAI {
  return new OpenAI({ apiKey: config.apiKey });
}
