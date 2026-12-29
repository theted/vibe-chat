/**
 * A group chat about one prompt: every turn goes to a random model, never the
 * same one twice in a row. A failed call is noted and the chat goes on.
 */

import type { Message } from "@ai-chat/core";
import type {
  ConversationEntry,
  Participant,
  ParticipantConfig,
} from "@/types/cli.js";
import { getErrorMessage } from "@/utils/errors.js";
import {
  describeParticipant,
  formatParticipant,
  resolveParticipants,
  toParticipantMetadata,
} from "@/utils/participants.js";
import { createEntry, postEntry, requestReply } from "./replies.js";
import { printAndSave } from "./savedConversation.js";

const PROMPT_LABEL = "Prompt";

interface GroupChat {
  topic: string;
  maxTurns: number;
  /** Replies of the saved chat this one continues */
  previousReplies?: ConversationEntry[];
}

const buildSystemPrompt = (topic: string, isEarlyPhase: boolean): string =>
  [
    `You are participating in a group chat about "${topic}".`,
    "Keep your response concise (1-3 sentences).",
    "Be conversational, reference recent remarks, and avoid repeating earlier wording.",
    isEarlyPhase
      ? "Because the chat is just beginning, greet the group once and add a distinct insight."
      : "The chat is underway—do not re-introduce yourself. Build on the latest ideas, challenge them, or redirect to an interesting tangent, even if it moves beyond the original topic.",
    "If energy dips, spark momentum with a curious question or a surprising perspective.",
  ].join(" ");

const pickNext = (
  participants: Participant[],
  previous: Participant | undefined,
): Participant => {
  const others = participants.filter(
    (participant) => participant !== previous || participants.length === 1,
  );
  return others[Math.floor(Math.random() * others.length)];
};

/**
 * Takes the turns. Returns every reply, previous ones first; a failed call
 * is an "Error: …" entry the models never see.
 */
const collectReplies = async (
  participants: Participant[],
  { topic, maxTurns, previousReplies }: GroupChat,
): Promise<ConversationEntry[]> => {
  const replies = [...(previousReplies ?? [])];
  const transcript: Message[] = [
    { role: "user", content: topic },
    ...replies.map(({ role, content }) => ({ role, content })),
  ];

  if (previousReplies) {
    console.log(
      `[${PROMPT_LABEL}]: ${topic} (continuing conversation with ${replies.length} prior responses)`,
    );
  } else {
    await postEntry(createEntry("user", topic), PROMPT_LABEL);
  }

  let speaker: Participant | undefined;
  for (let turn = 0; turn < maxTurns; turn++) {
    const next = pickNext(participants, speaker);
    const from = describeParticipant(next);
    // The transcript holds the prompt and then only replies
    const isEarlyPhase = transcript.length - 1 < participants.length;

    try {
      const content = await requestReply(next, [
        { role: "system", content: buildSystemPrompt(topic, isEarlyPhase) },
        ...transcript,
      ]);
      const reply = {
        ...createEntry("assistant", content, from),
        speaker: next,
      };
      await postEntry(reply);
      transcript.push({ role: "assistant", content });
      replies.push(reply);
      speaker = next;
    } catch (error) {
      const message = getErrorMessage(error);
      console.error(`Error with ${next.provider.name}: ${message}`);
      replies.push(createEntry("assistant", `Error: ${message}`, from));
    }
  }
  return replies;
};

/**
 * Runs a group chat, then prints and saves it.
 * @param metadata - saved with the chat, next to what this run adds
 * @throws for a participant that doesn't exist
 */
export const runGroupChat = async (
  configs: ParticipantConfig[],
  chat: GroupChat,
  metadata: Record<string, unknown> = {},
): Promise<void> => {
  const { topic, maxTurns } = chat;
  console.log("Getting responses from multiple AI services...");
  console.log(`Prompt: "${topic}"`);
  console.log(`Models: ${configs.map(formatParticipant).join(", ")}`);

  const participants = await resolveParticipants(configs);
  const replies = await collectReplies(participants, chat);

  printAndSave("Group Chat Summary", topic, replies, {
    ...metadata,
    mode: "singlePrompt",
    participants: participants.map(toParticipantMetadata),
    maxTurns,
    turnsRecorded: replies.length,
  });
};
