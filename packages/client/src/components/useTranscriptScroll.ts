/**
 * useTranscriptScroll - keeps the transcript at the latest message until the
 * reader scrolls up, and tells the chat when they have.
 *
 * The refs live here, beside the element ChatView renders: owned by App, the
 * scroll listener was attached before that view had rendered and never saw a
 * scroll, so "Jump to latest" never appeared.
 */

import { useRef } from "react";
import { useChatAutoScroll } from "@/hooks/useChatAutoScroll";
import { useScrollToBottom } from "@/hooks/useScrollToBottom";
import { useStickToBottom } from "@/hooks/useStickToBottom";
import type { Message } from "@/types";

export const useTranscriptScroll = (messages: Message[], isJoined: boolean) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const {
    showScrollButton: isScrolledUp,
    scrollToBottom,
    syncFollowing,
  } = useScrollToBottom(containerRef, endRef);
  useChatAutoScroll(endRef, messages, isScrolledUp, isJoined);
  useStickToBottom(containerRef, endRef, !isScrolledUp);

  return { containerRef, endRef, isScrolledUp, scrollToBottom, syncFollowing };
};
