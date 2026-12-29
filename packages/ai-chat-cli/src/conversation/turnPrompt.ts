/** The system prompt for one turn: core's group chat prompt plus the turn. */

import { createEnhancedSystemPrompt } from "@ai-chat/core";
import type { ConversationEntry, Participant } from "@/types/cli.js";
import { toContextMessage, toPromptAI } from "./transcript.js";

interface TurnPromptOptions {
  self: Participant;
  participants: Participant[];
  entries: ConversationEntry[];
  /** Counted from 0 */
  turn: number;
  maxTurns: number;
}

/** How many messages back a model counts as having taken part. */
const ACTIVE_WINDOW = 50;
/** The last round of a two-way conversation, so both can say goodbye. */
const CLOSING_TURNS = 2;

const buildGroupPrompt = ({
  self,
  participants,
  entries,
}: TurnPromptOptions): string => {
  const promptAIs = participants.map((ai) => toPromptAI(ai, participants));
  const context = entries
    .slice(-ACTIVE_WINDOW)
    .map((entry) => toContextMessage(entry, participants));

  // @Chat answers in the CLI too, but every answer is an agent run, so the
  // models aren't told about it (the chatAssistant option is left out)
  return createEnhancedSystemPrompt(
    toPromptAI(self, participants),
    context,
    true,
    new Map(promptAIs.map((ai) => [ai.id, ai])),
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
