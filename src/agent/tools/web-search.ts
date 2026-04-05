import "server-only";

import * as cheerio from "cheerio";
import type { NormalizedSearchHit } from "@/vertex-ai/types";
import type { ToolHandler } from "./registry";

const MAX_REFERENCE_HITS_PER_WEB_CALL = 3;

function mergeSearchHitsInto(
  collected: NormalizedSearchHit[],
  hits: NormalizedSearchHit[],
): void {
  const seen = new Set(collected.map((h) => h.url));
  for (const hit of hits) {
    const url = typeof hit.url === "string" ? hit.url.trim() : "";
    if (!url || seen.has(url)) {
      continue;
    }
    seen.add(url);
    collected.push(hit);
  }
}

/**
 * Fetch HTML content from a URL and extract clean text using cheerio.
 */
async function fetchPageContent(url: string): Promise<string> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ChatMockBot/1.0)",
      },
      signal: AbortSignal.timeout(5000), // 5 seconds timeout
    });

    if (!response.ok) {
      return "";
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Remove unwanted elements
    $("script, style, noscript, iframe, svg, img, header, footer, nav, aside").remove();

    // Extract text and clean it up
    let text = $("body").text();
    text = text.replace(/\s+/g, " ").trim();

    // Limit length to avoid blowing up the context window
    const MAX_CONTENT_LENGTH = 3000;
    if (text.length > MAX_CONTENT_LENGTH) {
      text = text.substring(0, MAX_CONTENT_LENGTH) + "...";
    }
    return text;
  } catch (err) {
    console.error(`[tools/web-search] Failed to fetch content for ${url}:`, err);
    return "";
  }
}

export const webSearchHandler: ToolHandler = async (call, context) => {
  let query: string;
  try {
    const parsed = JSON.parse(call.arguments) as { query?: unknown };
    if (typeof parsed.query !== "string" || !parsed.query.trim()) {
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "invalid_arguments",
          message: "Missing or invalid query.",
        }),
      };
    }
    query = parsed.query.trim();
  } catch {
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "invalid_arguments",
        message: "Could not parse tool arguments.",
      }),
    };
  }

  const apiKey = process.env.GOOGLE_CUSTOM_SEARCH_API_KEY;
  const engineId = process.env.GOOGLE_CUSTOM_SEARCH_ENGINE_ID;

  if (!apiKey || !engineId) {
    console.error("[tools/web-search] Missing Google Custom Search API credentials");
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "search_failed",
        message: "Search API is not configured.",
      }),
    };
  }

  try {
    const url = new URL("https://customsearch.googleapis.com/customsearch/v1");
    url.searchParams.set("key", apiKey);
    url.searchParams.set("cx", engineId);
    url.searchParams.set("q", query);
    url.searchParams.set("num", "3"); // Top 3 results

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "No error body");
      let apiMessage: string | undefined;
      if (errorText.trim().startsWith("{")) {
        try {
          const body = JSON.parse(errorText) as {
            error?: { message?: string; code?: number };
          };
          apiMessage = body.error?.message;
        } catch {
          /* ignore */
        }
      }
      if (res.status === 403 && apiMessage?.includes("Custom Search JSON API")) {
        console.warn(
          "[tools/web-search] Custom Search API not enabled or key has no access (403). Enable it in Google Cloud for the API key's project.",
        );
        return {
          type: "function_call_output",
          call_id: call.call_id,
          output: JSON.stringify({
            error: "search_failed",
            message:
              "Google Custom Search JSON API is not enabled for this API key's project, or the key lacks access. Enable Custom Search API in Google Cloud Console and use a key from that project.",
          }),
        };
      }
      console.warn(
        `[tools/web-search] Google Custom Search API HTTP ${res.status}`,
        apiMessage ?? errorText.slice(0, 200),
      );
      return {
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify({
          error: "search_failed",
          message: "Search could not be completed.",
        }),
      };
    }

    const data = await res.json();
    const items = data.items || [];

    const hitsWithContent = await Promise.all(
      items.slice(0, MAX_REFERENCE_HITS_PER_WEB_CALL).map(async (item: any) => {
        const link = item.link || "";
        const title = item.title || "";
        const snippet = item.snippet || "";

        let content = "";
        if (link) {
          content = await fetchPageContent(link);
        }

        return {
          title,
          url: link,
          snippet,
          content, // Included in the LLM output
        };
      })
    );

    // Merge into context for UI references (UI expects NormalizedSearchHit)
    const normalizedHits: NormalizedSearchHit[] = hitsWithContent.map((h) => ({
      title: h.title,
      url: h.url,
      snippet: h.snippet,
    }));
    mergeSearchHitsInto(context.collectedSources, normalizedHits);

    if (process.env.NODE_ENV === "development") {
      console.log("[tools/web-search] hits", { query, hitCount: hitsWithContent.length });
    }

    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({ hits: hitsWithContent }),
    };
  } catch (e) {
    console.error("[tools/web-search] Web search failed", e);
    return {
      type: "function_call_output",
      call_id: call.call_id,
      output: JSON.stringify({
        error: "search_failed",
        message: "Search could not be completed.",
      }),
    };
  }
};