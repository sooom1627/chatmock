import "server-only";

import { ROLE } from "./role";
import { RESPONSE_POLICY } from "./response-policy";
import { QUESTION_CLASSIFICATION } from "./question-classification";
import { SEARCH_GUIDELINES } from "./search-guidelines";
import { CONTEXT_RESOLUTION } from "./context-resolution";
import { ANSWER_RULES } from "./answer-rules";
import { TOOL_OUTPUT } from "./tool-output";
import { FEW_SHOT } from "./few-shot";
import { PROHIBITIONS } from "./prohibitions";

/**
 * 各セクションを独立したファイルに分割し、変更差分を局所化する。
 * セクション順序はここで管理する。
 */
const SECTIONS = [
  ROLE,
  RESPONSE_POLICY,
  QUESTION_CLASSIFICATION,
  SEARCH_GUIDELINES,
  CONTEXT_RESOLUTION,
  ANSWER_RULES,
  TOOL_OUTPUT,
  FEW_SHOT,
  PROHIBITIONS,
] as const;

const STATIC_INSTRUCTIONS = SECTIONS.join("\n\n---\n\n");

/**
 * システム指示全文。先頭に「本日の日付」を注入する（過去イベント等の時系列判断用）。
 */
export function buildSystemInstructions(): string {
  const today = new Date().toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const dateSection = `本日の日付: ${today}`;
  return [dateSection, STATIC_INSTRUCTIONS].join("\n\n---\n\n");
}
