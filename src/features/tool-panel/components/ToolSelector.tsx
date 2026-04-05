"use client";

import Link from "next/link";
import { useState } from "react";

import type { SearchVarianceFlags } from "@/shared/types/search-variance";

type ToolMeta = {
  name: string;
  label: string;
  description: string;
};

const TOOLS: ToolMeta[] = [
  {
    name: "vertex_search",
    label: "Vertex Search",
    description: "公式ドキュメント検索（営業時間・フロア・ショップ情報など）",
  },
  {
    name: "mistore_events",
    label: "Mistore Events",
    description: "伊勢丹新宿店の開催中イベント・催事一覧を取得",
  },
  {
    name: "fetch_page",
    label: "Fetch Page",
    description: "指定 URL のページ本文を取得して内容を確認",
  },
  {
    name: "shinjuku_brand",
    label: "Shinjuku Brand",
    description: "新宿店 店頭ブランドのフロア・売場・カテゴリ・電話を CSV から参照",
  },
];

function AccordionChevron({ expanded }: { expanded: boolean }) {
  return (
    <span
      className={[
        "inline-flex shrink-0 text-zinc-400 transition-transform duration-200 dark:text-zinc-500",
        expanded ? "rotate-180" : "rotate-0",
      ].join(" ")}
      aria-hidden
    >
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path
          d="M3 4.5L6 7.5L9 4.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

type Props = {
  enabledTools: string[];
  onToggle: (toolName: string) => void;
  searchVariance: SearchVarianceFlags;
  onSearchVarianceChange: (
    key: keyof SearchVarianceFlags,
    value: boolean,
  ) => void;
};

export function ToolSelector({
  enabledTools,
  onToggle,
  searchVariance,
  onSearchVarianceChange,
}: Props) {
  const [expandedTools, setExpandedTools] = useState<Set<string>>(
    () => new Set(),
  );

  const toggleAccordion = (name: string) => {
    setExpandedTools((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <aside className="flex h-full flex-col overflow-y-auto border-r border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/50">
      <header className="flex shrink-0 items-center gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-400 dark:bg-sky-500"
          aria-hidden
        />
        <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Tools
        </h2>
      </header>
      <ul className="flex flex-col gap-2 p-3" role="list">
        {TOOLS.map((tool) => {
          const enabled = enabledTools.includes(tool.name);
          const expanded = expandedTools.has(tool.name);
          const varianceKey: keyof SearchVarianceFlags | null =
            tool.name === "mistore_events"
              ? "mistoreEvents"
              : tool.name === "shinjuku_brand"
                ? "shinjukuBrand"
                : null;

          const headerId = `tool-acc-h-${tool.name}`;
          const panelId = `tool-acc-p-${tool.name}`;

          return (
            <li
              key={tool.name}
              className={[
                "overflow-hidden rounded-lg border transition-colors",
                enabled
                  ? "border-sky-200 bg-white dark:border-sky-800/50 dark:bg-sky-950/20"
                  : "border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800/40",
              ].join(" ")}
            >
              <div className="flex items-stretch">
                <button
                  type="button"
                  id={headerId}
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => toggleAccordion(tool.name)}
                  className={[
                    "flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left",
                    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-500",
                  ].join(" ")}
                >
                  <AccordionChevron expanded={expanded} />
                  <span
                    className={[
                      "min-w-0 flex-1 text-xs font-semibold",
                      enabled
                        ? "text-sky-800 dark:text-sky-200"
                        : "text-zinc-700 dark:text-zinc-200",
                    ].join(" ")}
                  >
                    {tool.label}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggle(tool.name);
                  }}
                  title={enabled ? "ツールを無効にする" : "ツールを有効にする"}
                  className={[
                    "flex shrink-0 items-center border-l px-3 transition-colors",
                    enabled
                      ? "border-sky-100 bg-sky-50/80 hover:bg-sky-100/80 dark:border-sky-800/40 dark:bg-sky-950/30 dark:hover:bg-sky-900/40"
                      : "border-zinc-100 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-700/50",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "h-4 w-4 shrink-0 rounded-full border-2 transition-colors",
                      enabled
                        ? "border-sky-500 bg-sky-500"
                        : "border-zinc-300 bg-transparent dark:border-zinc-500",
                    ].join(" ")}
                    aria-hidden
                  />
                </button>
              </div>

              <div
                id={panelId}
                role="region"
                aria-labelledby={headerId}
                hidden={!expanded}
              >
                <div className="space-y-2 border-t border-zinc-100 px-3 py-2.5 dark:border-zinc-700/80">
                  <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {tool.description}
                  </p>
                  {enabled && varianceKey != null ? (
                    <label className="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50/80 px-2.5 py-2 text-[11px] text-zinc-600 dark:border-zinc-600 dark:bg-zinc-900/50 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 shrink-0 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 dark:border-zinc-500 dark:bg-zinc-900"
                        checked={searchVariance[varianceKey]}
                        onChange={(e) =>
                          onSearchVarianceChange(varianceKey, e.target.checked)
                        }
                      />
                      <span>検索揺れ対応</span>
                    </label>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {process.env.NODE_ENV === "development" ? (
        <div className="shrink-0 border-t border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
          <Link
            href="/dev/diagrams"
            className="text-[11px] font-medium text-sky-700 underline-offset-2 hover:text-sky-600 hover:underline dark:text-sky-400 dark:hover:text-sky-300"
          >
            エージェント構成図を開く
          </Link>
        </div>
      ) : null}
      <div className="mt-auto shrink-0 border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
          {enabledTools.length} / {TOOLS.length} 有効
        </p>
        <p className="mt-1 text-[10px] leading-snug text-zinc-400 dark:text-zinc-500">
          揺れ: 催事 {searchVariance.mistoreEvents ? "ON" : "OFF"} · ブランド{" "}
          {searchVariance.shinjukuBrand ? "ON" : "OFF"}
        </p>
      </div>
    </aside>
  );
}

export const ALL_TOOL_NAMES = TOOLS.map((t) => t.name);
