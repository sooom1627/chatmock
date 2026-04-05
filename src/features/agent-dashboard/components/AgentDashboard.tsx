"use client";

import { useState } from "react";

import { ChatWindow } from "@/features/support-chat/components/ChatWindow";
import { ToolSelector, ALL_TOOL_NAMES } from "@/features/tool-panel";
import { TraceLog } from "@/features/agent-log";

export function AgentDashboard() {
  const [enabledTools, setEnabledTools] = useState<string[]>(ALL_TOOL_NAMES);

  const handleToggle = (toolName: string) => {
    setEnabledTools((prev) =>
      prev.includes(toolName)
        ? prev.filter((t) => t !== toolName)
        : [...prev, toolName],
    );
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      <div className="w-[280px] shrink-0">
        <ToolSelector enabledTools={enabledTools} onToggle={handleToggle} />
      </div>

      <ChatWindow
        enabledTools={enabledTools}
        traceSlot={(messages) => <TraceLog messages={messages} />}
      />
    </div>
  );
}
