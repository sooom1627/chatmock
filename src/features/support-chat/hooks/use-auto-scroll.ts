"use client";

import type { UIMessage } from "ai";
import { useCallback, useEffect, useRef } from "react";

const NEAR_BOTTOM_THRESHOLD = 80;

export function useAutoScroll(
  messages: UIMessage[],
  containerRef: React.RefObject<HTMLDivElement | null>,
  anchorRef: React.RefObject<HTMLDivElement | null>,
) {
  const shouldStick = useRef(true);

  const isNearBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return true;
    return (
      el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_THRESHOLD
    );
  }, [containerRef]);

  const scrollToBottom = useCallback(() => {
    anchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [anchorRef]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onScroll = () => {
      shouldStick.current = isNearBottom();
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [containerRef, isNearBottom]);

  useEffect(() => {
    if (shouldStick.current) {
      scrollToBottom();
    }
  }, [messages, scrollToBottom]);

  const scrollOnDelta = useCallback(() => {
    if (shouldStick.current) {
      anchorRef.current?.scrollIntoView({ behavior: "instant" });
    }
  }, [anchorRef]);

  return { scrollOnDelta };
}
