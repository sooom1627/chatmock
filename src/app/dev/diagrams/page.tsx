import { existsSync, readdirSync } from "fs";
import { notFound } from "next/navigation";
import path from "path";

export const metadata = {
  title: "Agent diagrams (dev)",
};

/**
 * Development-only: preview exported SVGs from public/diagrams/export.
 * Generate them with: pnpm diagrams:export
 */
export default function DevDiagramsPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  const dir = path.join(process.cwd(), "public/diagrams/export");
  const files = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.endsWith(".svg")).sort()
    : [];

  return (
    <main className="min-h-0 flex-1 overflow-y-auto bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto max-w-4xl px-6 py-10 pb-16">
        <h1 className="text-2xl font-semibold tracking-tight">
          エージェント構成図（開発用プレビュー）
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          ソースは{" "}
          <code className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs dark:bg-zinc-800">
            src/agent/diagrams/agent-architecture.drawio
          </code>
          。SVG は{" "}
          <code className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs dark:bg-zinc-800">
            pnpm diagrams:export
          </code>{" "}
          で{" "}
          <code className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs dark:bg-zinc-800">
            public/diagrams/export/
          </code>{" "}
          に出力する。編集は VS Code の Draw.io Integration 推奨（{" "}
          <code className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs dark:bg-zinc-800">
            .vscode/extensions.json
          </code>
          ）。
        </p>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          仕様の説明はリポジトリ直下の{" "}
          <code className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs dark:bg-zinc-800">
            src/agent/ARCHITECTURE.md
          </code>{" "}
          §2「図表」を参照。
        </p>

        {files.length === 0 ? (
          <div
            className="mt-8 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100"
            role="status"
          >
            <p className="font-medium">SVG がまだありません</p>
            <p className="mt-2">
              ターミナルで{" "}
              <code className="rounded bg-amber-100/80 px-1 dark:bg-amber-900/50">
                pnpm diagrams:export
              </code>{" "}
              を実行してください（draw.io CLI または Docker が必要です）。
            </p>
          </div>
        ) : (
          <ul className="mt-10 flex flex-col gap-12">
            {files.map((f) => (
              <li key={f}>
                <h2 className="mb-3 text-sm font-medium text-zinc-500 dark:text-zinc-400">
                  {f}
                </h2>
                {/* eslint-disable-next-line @next/next/no-img-element -- local SVG export; dimensions vary */}
                <img
                  src={`/diagrams/export/${f}`}
                  alt=""
                  className="max-w-full rounded-lg border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900"
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
