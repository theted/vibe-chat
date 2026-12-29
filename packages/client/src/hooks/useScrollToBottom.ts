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

const isNearBottom = ({ scrollTop, scrollHeight, clientHeight }: HTMLElement) =>
  scrollTop + clientHeight >= scrollHeight - NEAR_BOTTOM_THRESHOLD;

export const useScrollToBottom = (
  containerRef: RefObject<HTMLDivElement | null>,
  messagesEndRef: RefObject<HTMLDivElement | null>,
) => {
  const [showScrollButton, setShowScrollButton] = useState(false);

  const lastScrollTopRef = useRef(0);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => clearTimeout(hideTimerRef.current), []);

  // Content that grows under a still reader fires no scroll event, so whether
  // they are still at the end has to be asked
  const syncFollowing = useCallback(() => {
    const container = containerRef.current;
    if (container) setShowScrollButton(!isNearBottom(container));
  }, [containerRef]);

  // Show/hide scroll button based on scroll position. Only moving up starts
  // it: a smooth scroll on its way down to a tall new message is also far
  // from the bottom, and counting that stopped the transcript following.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const { scrollTop } = container;
      const hasMovedUp = scrollTop < lastScrollTopRef.current;
      lastScrollTopRef.current = scrollTop;
      if (isNearBottom(container)) setShowScrollButton(false);
      else if (hasMovedUp) {
        // Up again right after a jump to the end: the reader is staying here
        clearTimeout(hideTimerRef.current);
        setShowScrollButton(true);
      }
    };

    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, [containerRef]);

  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout(
        () => setShowScrollButton(false),
        SCROLL_BUTTON_HIDE_DELAY_MS,
      );
    }
  }, [messagesEndRef]);

  return { showScrollButton, scrollToBottom, syncFollowing };
};
