import { ChatWindow } from "@/features/support-chat";

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-zinc-100 p-4 dark:bg-zinc-950">
      <div className="flex h-[min(100dvh-2rem,900px)] w-full max-w-3xl min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-lg shadow-zinc-200/50 dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-black/40">
        <ChatWindow />
      </div>
    </main>
  );
}
