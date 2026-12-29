/** Starts a new conversation or group chat, and saves it when it's done. */

import { RoundRobinConversation } from "@/conversation/RoundRobinConversation.js";
import { runGroupChat } from "@/conversation/groupChat.js";
import { printAndSave } from "@/conversation/savedConversation.js";
import { createInternalResponders } from "@/services/ChatMCPAssistant.js";
import type { StartArgs } from "@/types/cli.js";
import { getErrorMessage } from "@/utils/errors.js";
import {
  formatParticipant,
  resolveParticipants,
  toParticipantMetadata,
} from "@/utils/participants.js";

const startRoundRobin = async ({
  participants: configs,
  topic,
  maxTurns,
}: StartArgs): Promise<void> => {
  console.log("Starting AI conversation...");
  console.log(`Topic: "${topic}"`);
  console.log(`Participants: ${configs.map(formatParticipant).join(", ")}`);
  console.log(`Max turns: ${maxTurns}`);

  const participants = resolveParticipants(configs, "Added");
  const conversation = new RoundRobinConversation(
    participants,
    await createInternalResponders(),
  );
  await conversation.start(topic, maxTurns);

  printAndSave("Conversation Summary", topic, conversation.entries, {
    mode: "conversation",
    participants: participants.map(toParticipantMetadata),
    maxTurns,
  });
};

/** Runs the `start` command. Problems are reported, not thrown. */
export const startConversation = async (args: StartArgs): Promise<void> => {
  try {
    await (args.singlePromptMode
      ? runGroupChat(args.participants, args)
      : startRoundRobin(args));
  } catch (error) {
    const message = getErrorMessage(error);
    console.error(`Error: ${message}`);
    if (message.includes("API key")) {
      console.log(
        "\nMake sure you've set up your .env file with the required API keys.",
      );
      console.log("See .env.example for the required variables.");
    }
  }
};
