import { NextResponse } from "next/server";

import { runAgent } from "@/agent";

export const runtime = "nodejs";

type Body = {
  message?: string;
  history?: { role: string; content: string }[];
};

/**
 * チャット API。接合点: `runAgent` 実行。将来 SSE に拡張する。
 */
export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    return NextResponse.json({ error: "message is required" }, { status: 400 });
  }

  if (process.env.NODE_ENV === "development") {
    console.log("[api/chat] → runAgent", {
      message,
      historyTurns: body.history?.length ?? 0,
    });
  }

  try {
    const { text } = await runAgent({
      userMessage: message,
      history: body.history,
    });
    if (process.env.NODE_ENV === "development") {
      console.log("[api/chat] ← reply", text);
    }
    return NextResponse.json({ reply: text });
  } catch (e) {
    console.error("[api/chat]", e);
    return NextResponse.json(
      { error: "Chat request failed" },
      { status: 502 },
    );
  }
}
