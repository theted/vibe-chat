/**
 * useQuoteReply - the message the composer is quote-replying to. Kept as an
 * id and looked up in the loaded messages, so a reply whose message left the
 * list (another room, /clear) drops instead of quoting something not shown.
 */

import { useCallback, useState } from "react";
import type { Message } from "@/types";

export const useQuoteReply = (
  messagesById: Map<string, Message>,
  onSendMessage: (content: string, replyToMessageId?: string) => boolean,
) => {
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const replyingTo = replyToId ? (messagesById.get(replyToId) ?? null) : null;

  const startReply = useCallback(
    (message: Message) => setReplyToId(message.id),
    [],
  );
  const cancelReply = useCallback(() => setReplyToId(null), []);
  const sendMessage = useCallback(
    (content: string): boolean => {
      if (!replyingTo) return onSendMessage(content);
      // A refused message keeps its reply target along with its text
      const isSent = onSendMessage(content, replyingTo.id) !== false;
      if (isSent) setReplyToId(null);
      return isSent;
    },
    [onSendMessage, replyingTo],
  );

  return { replyingTo, startReply, cancelReply, sendMessage };
};
