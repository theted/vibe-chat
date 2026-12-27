/**
 * useScrollToBottom Hook - Manages scroll-to-bottom button visibility and behavior
 */

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  type RefObject,
} from "react";

const NEAR_BOTTOM_THRESHOLD = 100;
const SCROLL_BUTTON_HIDE_DELAY_MS = 500;

export const useScrollToBottom = (
  containerRef: RefObject<HTMLDivElement | null>,
  messagesEndRef: RefObject<HTMLDivElement | null>,
) => {
  const [showScrollButton, setShowScrollButton] = useState(false);

  const lastScrollTopRef = useRef(0);

  // Show/hide scroll button based on scroll position. Only moving up starts
  // it: a smooth scroll on its way down to a tall new message is also far
  // from the bottom, and counting that stopped the transcript following.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isNearBottom =
        scrollTop + clientHeight >= scrollHeight - NEAR_BOTTOM_THRESHOLD;
      const hasMovedUp = scrollTop < lastScrollTopRef.current;
      lastScrollTopRef.current = scrollTop;
      if (isNearBottom) setShowScrollButton(false);
      else if (hasMovedUp) setShowScrollButton(true);
    };

    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, [containerRef]);

  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
      setTimeout(() => setShowScrollButton(false), SCROLL_BUTTON_HIDE_DELAY_MS);
    }
  }, [messagesEndRef]);

  return { showScrollButton, scrollToBottom };
};
