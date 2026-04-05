"use client";

import Link from "next/link";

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

type Props = {
  enabledTools: string[];
  onToggle: (toolName: string) => void;
};

export function ToolSelector({ enabledTools, onToggle }: Props) {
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
      <ul className="flex flex-col gap-1 p-3">
        {TOOLS.map((tool) => {
          const enabled = enabledTools.includes(tool.name);
          return (
            <li key={tool.name}>
              <button
                type="button"
                onClick={() => onToggle(tool.name)}
                className={[
                  "w-full rounded-lg border px-3 py-2.5 text-left transition-colors",
                  enabled
                    ? "border-sky-200 bg-sky-50 dark:border-sky-800/60 dark:bg-sky-900/20"
                    : "border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/50 dark:hover:border-zinc-600",
                ].join(" ")}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={[
                      "text-xs font-semibold",
                      enabled
                        ? "text-sky-700 dark:text-sky-300"
                        : "text-zinc-600 dark:text-zinc-300",
                    ].join(" ")}
                  >
                    {tool.label}
                  </span>
                  <span
                    className={[
                      "h-4 w-4 shrink-0 rounded-full border-2 transition-colors",
                      enabled
                        ? "border-sky-500 bg-sky-500"
                        : "border-zinc-300 bg-transparent dark:border-zinc-600",
                    ].join(" ")}
                    aria-hidden
                  />
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
                  {tool.description}
                </p>
              </button>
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
      </div>
    </aside>
  );
}

export const ALL_TOOL_NAMES = TOOLS.map((t) => t.name);
