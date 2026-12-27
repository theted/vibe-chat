/**
 * useUnread - what has arrived since the reader scrolled up. The last message
 * on screen at that moment is the marker; everything after it, apart from the
 * reader's own messages and system lines, is new to them. The divider stays
 * where it was once they get there, until they scroll away again.
 */

import { useEffect, useMemo, useState } from "react";
import type { Message } from "@/types";

const NONE: Message[] = [];

export const useUnread = (
  messages: Message[],
  isScrolledUp: boolean,
  username: string,
): { unread: Message[]; dividerId: string | null } => {
  const [dividerId, setDividerId] = useState<string | null>(null);
  const [markerId, setMarkerId] = useState<string | null>(null);
  const lastId = messages[messages.length - 1]?.id ?? null;

  useEffect(() => {
    if (!isScrolledUp) setMarkerId(lastId);
  }, [isScrolledUp, lastId]);

  const unread = useMemo(() => {
    if (!isScrolledUp || !markerId) return NONE;
    const markerIndex = messages.findIndex(({ id }) => id === markerId);
    // Another room, or /clear: nothing here is "since you scrolled up"
    if (markerIndex < 0) return NONE;
    return messages
      .slice(markerIndex + 1)
      .filter(
        ({ sender, senderType }) =>
          senderType !== "system" &&
          !(senderType === "user" && sender === username),
      );
  }, [messages, isScrolledUp, markerId, username]);

  const firstUnreadId = unread[0]?.id ?? null;
  useEffect(() => {
    if (isScrolledUp) setDividerId(firstUnreadId);
  }, [isScrolledUp, firstUnreadId]);

  return { unread, dividerId };
};
