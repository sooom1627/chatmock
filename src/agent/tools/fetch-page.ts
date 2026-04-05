import "server-only";

import * as cheerio from "cheerio";
import type { NormalizedSearchHit } from "@/vertex-ai/types";
import type { ToolHandler } from "./registry";

/** fetch_page ツールで取得を許可するドメイン。 */
const ALLOWED_DOMAINS = [
  "isetan.mistore.jp",
  "www.isetan.mistore.jp",
  "www.mistore.jp",
  "mistore.jp",
  "mi-journey.jp",
];

const MAX_CONTENT_LENGTH = 3000;
const FETCH_TIMEOUT_MS = 10_000;
const FETCH_RETRY_TIMEOUT_MS = 8_000;
const MAX_BODY_BYTES = 512 * 1024; // 512 KB

/** ブラウザに近いリクエストヘッダー（WAF/CDN 対策）。 */
const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ja,en;q=0.5",
};

/**
 * ReadableStream から最大 maxBytes まで読み取り、文字列として返す。
 * ボディが巨大なページでもタイムアウトを防ぐ。
 */
async function readBodyCapped(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let totalBytes = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      totalBytes += value.byteLength;
      chunks.push(decoder.decode(value, { stream: true }));
      if (totalBytes >= maxBytes) break;
    }
  } finally {
    reader.releaseLock();
  }
  return chunks.join("");
}

/**
 * URL からページの HTML を取得し、タイトルと本文テキストを返す。
 */
async function fetchPageContent(
  url: string,
  timeoutMs: number = FETCH_TIMEOUT_MS,
): Promise<{ title: string; text: string }> {
  const response = await fetch(url, {
    headers: BROWSER_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const html = response.body
    ? await readBodyCapped(response.body, MAX_BODY_BYTES)
    : await response.text();
  const $ = cheerio.load(html);

  const title = $("title").text().trim() || url;

  // Remove unwanted elements
  $(
    "script, style, noscript, iframe, svg, img, header, footer, nav, aside",
  ).remove();

  let text = $("body").text();
  text = text.replace(/\s+/g, " ").trim();

  if (text.length > MAX_CONTENT_LENGTH) {
    text = text.substring(0, MAX_CONTENT_LENGTH) + "...";
  }

  return { title, text };
}

/**
 * URL のホスト名が許可ドメインに含まれるか検証する。
 */
function isDomainAllowed(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ALLOWED_DOMAINS.includes(lower);
}

export const fetchPageHandler: ToolHandler = async (call, context) => {
  // --- 引数パース ---
  let url: string;
  try {
    const parsed = JSON.parse(call.arguments) as { url?: unknown };
    if (typeof parsed.url !== "string" || !parsed.url.trim()) {
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "invalid_url",
          message: "URL が指定されていません。",
        }),
      };
    }
    url = parsed.url.trim();
  } catch {
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "invalid_url",
        message: "引数をパースできませんでした。",
      }),
    };
  }

  // --- URL バリデーション ---
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "invalid_url",
        message: "無効な URL 形式です。",
      }),
    };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "invalid_url",
        message: "http または https の URL のみ対応しています。",
      }),
    };
  }

  // --- ドメイン検証 ---
  if (!isDomainAllowed(parsed.hostname)) {
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "domain_not_allowed",
        message: `ドメイン「${parsed.hostname}」は許可されていません。許可ドメイン: ${ALLOWED_DOMAINS.join(", ")}`,
      }),
    };
  }

  // --- ページ取得（タイムアウト時 1 回リトライ） ---
  try {
    let result: { title: string; text: string };
    try {
      result = await fetchPageContent(url);
    } catch (err) {
      if (
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError")
      ) {
        console.warn(`[tools/fetch-page] Timeout, retrying: ${url}`);
        result = await fetchPageContent(url, FETCH_RETRY_TIMEOUT_MS);
      } else {
        throw err;
      }
    }
    const { title, text } = result;

    if (!text) {
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "fetch_failed",
          message: "ページの内容を取得できませんでした。",
        }),
      };
    }

    // collectedSources にマージ（UI 参照リンク用）
    const hit: NormalizedSearchHit = {
      title,
      url,
      snippet: text.substring(0, 200),
    };
    const seen = new Set(context.collectedSources.map((h) => h.url));
    if (!seen.has(url)) {
      context.collectedSources.push(hit);
    }

    if (process.env.NODE_ENV === "development") {
      console.log("[tools/fetch-page] fetched", {
        url,
        title,
        contentLength: text.length,
      });
    }

    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({ url, title, content: text }),
    };
  } catch (err) {
    console.error(`[tools/fetch-page] Failed to fetch ${url}:`, err);
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "fetch_failed",
        message: "ページの内容を取得できませんでした。",
      }),
    };
  }
};
