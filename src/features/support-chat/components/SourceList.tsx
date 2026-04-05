"use client";

import type { SourceUrlUIPart } from "ai";

type Props = {
  sources: SourceUrlUIPart[];
};

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "") || url;
  } catch {
    return url;
  }
}

function cardTitle(part: SourceUrlUIPart): string {
  const t = part.title?.trim();
  if (t) {
    return t;
  }
  try {
    const u = new URL(part.url);
    const path = u.pathname.replace(/\/$/, "") || "/";
    if (path === "/") {
      return hostLabel(part.url);
    }
    return path.length > 56 ? `${path.slice(0, 53)}…` : path;
  } catch {
    return part.url;
  }
}

export function SourceList({ sources }: Props) {
  if (sources.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 flex flex-col gap-2">
      <ul className="flex flex-wrap items-center gap-2" aria-label="参照リンク一覧">
        {sources.map((src, index) => {
          const title = cardTitle(src);
          const host = hostLabel(src.url);
          return (
            <li key={src.sourceId} className="max-w-full">
              <a
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${title}（${src.url}）を新しいタブで開く`}
                className="group flex max-w-full items-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-50/50 py-1 pl-1 pr-3 text-xs text-zinc-700 transition-all hover:border-zinc-300 hover:bg-white dark:border-zinc-700/80 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
              >
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-semibold text-zinc-500 shadow-sm dark:bg-zinc-800 dark:text-zinc-400">
                  {index + 1}
                </div>
                <span className="truncate font-medium">{title}</span>
                <span className="shrink-0 text-[10px] text-zinc-400 dark:text-zinc-500">
                  {host}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
