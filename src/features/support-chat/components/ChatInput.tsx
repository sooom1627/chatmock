"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
};

function readIsApplePlatform(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  return (
    /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    navigator.userAgent.includes("Mac")
  );
}

export function ChatInput({ value, onChange, onSubmit, disabled }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [composing, setComposing] = useState(false);
  const isApplePlatform = useSyncExternalStore(
    () => () => {},
    readIsApplePlatform,
    () => true,
  );

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const handleSubmit = () => {
    onSubmit();
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.style.height = "auto";
      }
    });
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-zinc-50/80 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/50">
      <textarea
        ref={textareaRef}
        className="max-h-[160px] min-h-[44px] w-full resize-none bg-transparent px-4 py-3 text-sm leading-relaxed text-zinc-900 outline-none placeholder:text-zinc-400 disabled:opacity-50 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        placeholder="メッセージを入力…"
        rows={1}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !composing) {
            e.preventDefault();
            handleSubmit();
          }
        }}
      />
      <div className="flex items-center justify-end gap-3 border-t border-zinc-200/80 px-3 py-2 dark:border-zinc-700/80">
        <p className="sr-only" id="chat-send-shortcut-hint">
          {isApplePlatform
            ? "Command と Enter で送信"
            : "Control と Enter で送信"}
        </p>
        <div
          className="hidden items-center gap-1 text-[10px] text-zinc-400 sm:flex dark:text-zinc-500"
          aria-hidden
        >
          {isApplePlatform ? (
            <>
              <kbd className="rounded border border-zinc-300 bg-white px-1 py-0.5 font-sans dark:border-zinc-600 dark:bg-zinc-800">
                ⌘
              </kbd>
              <kbd className="rounded border border-zinc-300 bg-white px-1 py-0.5 font-sans dark:border-zinc-600 dark:bg-zinc-800">
                ↵
              </kbd>
            </>
          ) : (
            <>
              <kbd className="rounded border border-zinc-300 bg-white px-1 py-0.5 font-sans dark:border-zinc-600 dark:bg-zinc-800">
                Ctrl
              </kbd>
              <span>+</span>
              <kbd className="rounded border border-zinc-300 bg-white px-1 py-0.5 font-sans dark:border-zinc-600 dark:bg-zinc-800">
                Enter
              </kbd>
            </>
          )}
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-40 disabled:hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 dark:disabled:hover:bg-zinc-100"
          disabled={disabled || !value.trim()}
          onClick={handleSubmit}
          aria-describedby="chat-send-shortcut-hint"
        >
          送信
        </button>
      </div>
    </div>
  );
}
