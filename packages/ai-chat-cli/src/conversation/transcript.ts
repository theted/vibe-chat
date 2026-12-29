/**
 * What a participant reads of the conversation: core's labelled transcript,
 * where only its own messages are assistant turns. Without the labels a model
 * takes the others' replies for its own words.
 */

import {
  buildTranscript,
  extractReplyRef,
  normalizeAliasKey,
  stripOwnSpeakerLabel,
  TRANSCRIPT,
  type ContextMessage,
  type Message,
  type OrchestratorAIService,
} from "@ai-chat/core";
import type { ConversationEntry, Participant } from "@/types/cli.js";
import { describeParticipant } from "@/utils/participants.js";

const TURN_NOTE = `${TRANSCRIPT.TURN_HEADER}\nIt's your turn. ${TRANSCRIPT.NO_LABEL_REMINDER}`;

/** A participant the way core's prompt helpers know an AI. */
export const toPromptAI = (
  participant: Participant,
  participants: Participant[],
): OrchestratorAIService & { id: string } => ({
  // By position, because one model can take part twice
  id: `participant-${participants.indexOf(participant)}`,
  name: describeParticipant(participant),
  displayName: participant.name,
  // Without the "@", which the prompt puts in front itself
  alias: normalizeAliasKey(participant.name),
});

/** A message as core knows it. @Chat's have a name but no participant. */
export const toContextMessage = (
  { role, from, content, timestamp, speaker }: ConversationEntry,
  participants: Participant[],
): ContextMessage => ({
  content,
  sender: from,
  senderType: role === "user" ? "user" : "ai",
  aiId: speaker && toPromptAI(speaker, participants).id,
  timestamp: Date.parse(timestamp),
});

/** Everything `self` is sent for one turn. */
export const buildMessages = (
  systemPrompt: string,
  self: Participant,
  participants: Participant[],
  entries: ConversationEntry[],
): Message[] => [
  { role: "system", content: systemPrompt },
  ...buildTranscript(
    toPromptAI(self, participants),
    entries.map((entry) => toContextMessage(entry, participants)),
    TURN_NOTE,
  ),
];

/**
 * A reply without what the transcript tempts a model to copy: its own label
 * and the [reply #n] marker, which means nothing in the terminal.
 */
export const cleanReply = (reply: string, self: Participant): string =>
  stripOwnSpeakerLabel(extractReplyRef(reply).text, toPromptAI(self, [self]));
