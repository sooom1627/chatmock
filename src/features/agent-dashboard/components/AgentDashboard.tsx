"use client";

import { useState } from "react";

import { ChatWindow } from "@/features/support-chat/components/ChatWindow";
import { ToolSelector, ALL_TOOL_NAMES } from "@/features/tool-panel";
import { TraceLog } from "@/features/agent-log";
import {
  DEFAULT_SEARCH_VARIANCE,
  type SearchVarianceFlags,
} from "@/shared/types/search-variance";

export function AgentDashboard() {
  const [enabledTools, setEnabledTools] = useState<string[]>(ALL_TOOL_NAMES);
  const [searchVariance, setSearchVariance] = useState<SearchVarianceFlags>(
    DEFAULT_SEARCH_VARIANCE,
  );

  const handleToggle = (toolName: string) => {
    setEnabledTools((prev) =>
      prev.includes(toolName)
        ? prev.filter((t) => t !== toolName)
        : [...prev, toolName],
    );
  };

  const handleSearchVarianceChange = (
    key: keyof SearchVarianceFlags,
    value: boolean,
  ) => {
    setSearchVariance((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      <div className="w-[280px] shrink-0">
        <ToolSelector
          enabledTools={enabledTools}
          onToggle={handleToggle}
          searchVariance={searchVariance}
          onSearchVarianceChange={handleSearchVarianceChange}
        />
      </div>

      <ChatWindow
        enabledTools={enabledTools}
        searchVariance={searchVariance}
        traceSlot={(messages) => <TraceLog messages={messages} />}
      />
    </div>
  );
}
