/** The system prompt for one turn: core's group chat prompt plus the turn. */

import { createEnhancedSystemPrompt, normalizeAliasKey } from "@ai-chat/core";
import type { ConversationEntry, Participant } from "@/types/cli.js";

interface TurnPromptOptions {
  self: Participant;
  participants: Participant[];
  entries: ConversationEntry[];
  /** Counted from 0 */
  turn: number;
  maxTurns: number;
}

// Core doesn't export the types of its prompt builder's arguments
type PromptAI = Parameters<typeof createEnhancedSystemPrompt>[0];
type PromptContext = Parameters<typeof createEnhancedSystemPrompt>[1];

/** How many messages back a model counts as having taken part. */
const ACTIVE_WINDOW = 50;
/** The last round of a two-way conversation, so both can say goodbye. */
const CLOSING_TURNS = 2;

const buildGroupPrompt = ({
  self,
  participants,
  entries,
}: TurnPromptOptions): string => {
  // Ids by position, because one model can take part twice
  const idOf = (participant: Participant): string =>
    `participant-${participants.indexOf(participant)}`;
  const toPromptAI = (participant: Participant): PromptAI => ({
    id: idOf(participant),
    name: participant.name,
    displayName: participant.name,
    // Without the "@", which the prompt puts in front itself
    alias: normalizeAliasKey(participant.name),
  });
  const context: PromptContext = entries
    .slice(-ACTIVE_WINDOW)
    .map(({ content, from, speaker }) => ({
      content,
      sender: from,
      senderType: speaker ? "ai" : "user",
      aiId: speaker && idOf(speaker),
    }));

  // @Chat answers in the CLI too, but every answer is an agent run, so the
  // models aren't told about it (the chatAssistant option is left out)
  return createEnhancedSystemPrompt(
    toPromptAI(self),
    context,
    true,
    new Map(participants.map((ai) => [idOf(ai), toPromptAI(ai)])),
  );
};

const describeTurn = ({
  self,
  participants,
  entries,
  turn,
  maxTurns,
}: TurnPromptOptions): string => {
  const isClosing = turn >= maxTurns - CLOSING_TURNS;
  const lastSpeaker = entries[entries.length - 1]?.speaker;
  const otherNames = participants
    .filter((participant) => participant !== self)
    .map(({ name }) => name);

  return [
    "Turn context:",
    `- This is turn #${turn + 1} of ${maxTurns}${isClosing ? " (FINAL TURN)" : ""}`,
    `- Other participants: ${otherNames.join(", ")}`,
    isClosing
      ? "- IMPORTANT: This is the FINAL message. Say goodbye naturally without continuing the discussion."
      : "",
    lastSpeaker && lastSpeaker !== self
      ? "- DIRECTLY RESPOND to the last message from the other participant."
      : "",
  ].join("\n");
};

/** Builds the system prompt `self` gets for one turn. */
export const buildTurnPrompt = (options: TurnPromptOptions): string =>
  `${buildGroupPrompt(options)}\n\n${describeTurn(options)}`;
