/** Adds turns to a saved conversation, and saves the result as a new file. */

import { RoundRobinConversation } from "@/conversation/RoundRobinConversation.js";
import { runGroupChat } from "@/conversation/groupChat.js";
import {
  loadConversation,
  printAndSave,
} from "@/conversation/savedConversation.js";
import { createInternalResponders } from "@/services/ChatMCPAssistant.js";
import type { ContinueArgs, ConversationEntry } from "@/types/cli.js";
import { getErrorMessage } from "@/utils/errors.js";
import {
  participantsFromMetadata,
  resolveParticipants,
  toParticipantMetadata,
} from "@/utils/participants.js";

const isReply = ({ role }: ConversationEntry): boolean => role === "assistant";

const continueSavedConversation = async ({
  conversationFile,
  participants: overrides,
  additionalTurns,
}: ContinueArgs): Promise<void> => {
  const { filePath, topic, entries, metadata } =
    loadConversation(conversationFile);

  const configs =
    overrides.length > 0
      ? overrides
      : participantsFromMetadata(metadata.participants);
  if (configs.length === 0) {
    throw new Error(
      "Unable to determine participants. Specify overrides after the file path.",
    );
  }

  const mode =
    metadata.mode || (configs.length > 2 ? "singlePrompt" : "conversation");
  console.log(
    `Continuing in ${mode} mode with ${configs.length} participant(s).`,
  );
  const continuation = {
    ...metadata,
    continuedFrom: filePath,
    continuedAt: new Date().toISOString(),
    additionalTurns,
  };

  if (mode !== "conversation") {
    await runGroupChat(
      configs,
      {
        topic,
        maxTurns: additionalTurns,
        previousReplies: entries.filter(isReply),
      },
      continuation,
    );
    return;
  }

  const participants = await resolveParticipants(configs, "Loaded");
  const conversation = new RoundRobinConversation(
    participants,
    await createInternalResponders(),
  );
  await conversation.resume(entries, topic, additionalTurns);

  printAndSave("Updated Conversation Summary", topic, conversation.entries, {
    ...continuation,
    mode,
    participants: participants.map(toParticipantMetadata),
    totalTurns: conversation.entries.filter(isReply).length,
  });
};

/** Runs the `continue` command. Problems are reported, not thrown. */
export const continueConversation = async (
  args: ContinueArgs,
): Promise<void> => {
  try {
    await continueSavedConversation(args);
  } catch (error) {
    console.error(`Error continuing conversation: ${getErrorMessage(error)}`);
  }
};
