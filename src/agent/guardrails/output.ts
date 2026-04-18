import type { OutputGuardrail, GuardrailResult } from "./types";

/** 許可する URL ドメインのリスト。instructions の方針と同期して管理する。 */
const ALLOWED_DOMAINS = [
  "isetan.mistore.jp",
  "www.isetan.mistore.jp",
  "www.mistore.jp",
  "mistore.jp",
  "cp.mistore.jp",
  "mi-journey.jp",
];

const URL_PATTERN = /https?:\/\/([^/\s"'<>)]+)/g;

/**
 * モデルの出力に許可ドメイン以外の URL が含まれていないか検査する。
 * 違反時は `pass: false` でドメイン名を返す（ブロックではなくログ用）。
 */
export const urlDomainGuardrail: OutputGuardrail = {
  name: "url_domain_restriction",
  execute: (output): GuardrailResult => {
    const matches = output.matchAll(URL_PATTERN);
    for (const match of matches) {
      const host = match[1]?.split("/")[0]?.toLowerCase() ?? "";
      if (!ALLOWED_DOMAINS.includes(host)) {
        return { pass: false, reason: `disallowed domain: ${host}` };
      }
    }
    return { pass: true };
  },
};

/**
 * スタックトレースや OpenAI エラーメッセージなどの内部情報がリークしていないか検査する。
 */
export const internalLeakGuardrail: OutputGuardrail = {
  name: "internal_leak_detection",
  execute: (output): GuardrailResult => {
    const LEAK_PATTERNS = [
      /at\s+\w+\s+\(.*:\d+:\d+\)/,    // スタックトレース行
      /Error:\s+\w/,                    // エラーメッセージ先頭
      /OPENAI_API_KEY/i,                // 環境変数名
      /process\.env\./,                 // Node.js env 参照
    ];
    for (const pattern of LEAK_PATTERNS) {
      if (pattern.test(output)) {
        return { pass: false, reason: `internal info detected: ${pattern}` };
      }
    }
    return { pass: true };
  },
};
