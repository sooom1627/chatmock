import "server-only";

import { ROLE } from "./role";
import { RESPONSE_POLICY } from "./response-policy";
import { QUESTION_CLASSIFICATION } from "./question-classification";
import { buildSearchGuidelines } from "./search-guidelines";
import {
  DEFAULT_SEARCH_VARIANCE,
  type SearchVarianceFlags,
} from "@/shared/types/search-variance";
import { CONTEXT_RESOLUTION } from "./context-resolution";
import { ANSWER_RULES } from "./answer-rules";
import { TOOL_OUTPUT } from "./tool-output";
import { FEW_SHOT } from "./few-shot";
import { PROHIBITIONS } from "./prohibitions";

/**
 * 各セクションを独立したファイルに分割し、変更差分を局所化する。
 * セクション順序はここで管理する。
 */
const STATIC_SECTIONS = [
  ROLE,
  RESPONSE_POLICY,
  QUESTION_CLASSIFICATION,
  CONTEXT_RESOLUTION,
  ANSWER_RULES,
  TOOL_OUTPUT,
  FEW_SHOT,
  PROHIBITIONS,
] as const;

/**
 * システム指示全文。先頭に「本日の日付」を注入する（過去イベント等の時系列判断用）。
 */
export function buildSystemInstructions(options?: {
  searchVariance?: SearchVarianceFlags;
}): string {
  const searchVariance = options?.searchVariance ?? DEFAULT_SEARCH_VARIANCE;
  const sections = [
    ...STATIC_SECTIONS.slice(0, 3),
    buildSearchGuidelines(searchVariance),
    ...STATIC_SECTIONS.slice(3),
  ];
  const body = sections.join("\n\n---\n\n");
  const today = new Date().toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const dateSection = `本日の日付: ${today}`;
  return [dateSection, body].join("\n\n---\n\n");
}
