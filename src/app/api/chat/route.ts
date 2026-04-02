import { NextResponse } from "next/server";

export const runtime = "nodejs";

type Body = {
  message?: string;
  history?: { role: string; content: string }[];
};

/**
 * チャット API。接合点: 将来ここで `runAgent` を呼び、SSE に拡張する。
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

  // TODO(E05/E06): import { runAgent } from "@/agent" へ置き換え
  void body.history;

  return NextResponse.json({
    reply: `[stub] ${message}`,
  });
}
