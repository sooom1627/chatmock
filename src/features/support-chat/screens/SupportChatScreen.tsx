import { ChatWindow } from "../components/ChatWindow";

export function SupportChatScreen() {
  return (
    <section className="flex w-full max-w-2xl flex-col gap-4">
      <header>
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          サポートチャット
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          質問を入力して送信してください（モック: API 接続後に応答が返ります）。
        </p>
      </header>
      <ChatWindow />
    </section>
  );
}
