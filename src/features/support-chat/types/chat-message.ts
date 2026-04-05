import type { UIMessage } from "ai";

export type { UIMessage };

/** @deprecated Use `UIMessage` from `ai` */
export type ChatMessage = UIMessage;

export type ChatRole = "user" | "assistant";
