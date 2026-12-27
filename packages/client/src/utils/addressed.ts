/**
 * Whether a message is for the person reading: it @mentions them or
 * quote-replies something they wrote.
 */

import { findMentionMatches } from "@/utils/mentions";
import type { Message } from "@/types";

export const isAddressedTo = (message: Message, username: string): boolean => {
  if (!username || message.senderType === "system") return false;
  if (message.senderType === "user" && message.sender === username) {
    return false;
  }
  if (message.replyToSender === username) return true;

  const wanted = `@${username}`.toLowerCase();
  // With the name as an extra candidate, so it matches as a whole handle
  return findMentionMatches(message.content ?? "", [], [username]).some(
    (match) => match.text.toLowerCase() === wanted,
  );
};
