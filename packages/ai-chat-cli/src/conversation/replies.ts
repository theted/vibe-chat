/** Asking a participant for a reply, and posting what was said. */

import { streamText, type Message } from "@ai-chat/core";
import {
  MAX_STREAMED_RESPONSE_LENGTH,
  STREAM_WORD_DELAY_MS,
  USER_NAME,
} from "@/config/constants.js";
import { statsTracker } from "@/services/StatsTracker.js";
import type { ConversationEntry, Participant } from "@/types/cli.js";

/** One model call; a reply past the length limit is cut off. */
export const requestReply = async (
  { service }: Participant,
  messages: Message[],
): Promise<string> => {
  const { content } = await service.generateResponse(messages);
  return content.length > MAX_STREAMED_RESPONSE_LENGTH
    ? `${content.slice(0, MAX_STREAMED_RESPONSE_LENGTH)}...`
    : content;
};

/** A message said just now, by the user unless `from` names someone else. */
export const createEntry = (
  role: ConversationEntry["role"],
  content: string,
  from = USER_NAME,
): ConversationEntry => ({
  from,
  role,
  content,
  timestamp: new Date().toISOString(),
});

/**
 * Types a message out in the terminal and counts it in the stats.
 * @param label - name to show in front of it
 */
export const postEntry = async (
  { from, role, content, speaker }: ConversationEntry,
  label = from,
): Promise<void> => {
  // Not awaited: stats must not hold up the chat. The tracker logs failures.
  void statsTracker.recordMessage({
    role,
    content,
    provider: speaker?.provider.name ?? from,
    model: speaker?.model.id,
  });
  await streamText(content, `[${label}]: `, STREAM_WORD_DELAY_MS);
};
