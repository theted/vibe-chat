/**
 * Types shared across the CLI
 */

import type { AIModel, AIProvider, IAIService } from "@ai-chat/core";

/** A participant as typed on the command line: `provider[:MODEL]`. */
export interface ParticipantConfig {
  provider: string;
  model: string | null;
}

/** A participant with its provider and model looked up, ready to be asked. */
export interface Participant {
  providerKey: string;
  provider: AIProvider;
  modelKey: string;
  model: AIModel;
  service: IAIService;
  /**
   * "OpenAI (gpt-4o)": shown in a conversation, and what a saved reply is
   * matched by
   */
  name: string;
}

/** What a saved conversation records about each participant. */
export interface ParticipantMetadata {
  providerKey: string;
  providerAlias: string;
  providerName: string;
  modelKey: string;
  modelId: string;
}

export interface StartArgs {
  command: "start";
  participants: ParticipantConfig[];
  topic: string;
  maxTurns: number;
  /** A group chat: models are picked at random instead of taking turns. */
  singlePromptMode: boolean;
}

export interface ContinueArgs {
  command: "continue";
  conversationFile: string;
  /** Empty: the participants recorded in the file. */
  participants: ParticipantConfig[];
  additionalTurns: number;
}

export type ParsedArgs = StartArgs | ContinueArgs;

export interface ConversationEntry {
  from: string;
  role: "user" | "assistant";
  content: string;
  /** ISO time */
  timestamp: string;
  /** Set when one of this run's participants said it: not the user or @Chat */
  speaker?: Participant;
}

/** Answers messages addressed to it, outside the participants' turns. */
export interface InternalResponder {
  readonly name: string;
  shouldHandle(entry: ConversationEntry): boolean;
  /** The answer, or null for nothing to say. */
  handleMessage(entry: ConversationEntry): Promise<string | null>;
}
