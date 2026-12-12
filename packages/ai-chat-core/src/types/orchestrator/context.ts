/**
 * Context manager types: the rolling message window fed to AIs.
 */

import type { ChatMessageBase } from "@ai-chat/ai-configs";
import { Message } from "../index.js";

/**
 * A room chat message inside the orchestrator. Extends the shared wire shape
 * (ChatMessageBase) so server/client messages flow in without casts;
 * sender/senderType are optional here because internal prompt-instruction
 * messages don't carry them.
 */
export interface ContextMessage extends Omit<
  ChatMessageBase,
  "sender" | "senderType"
> {
  sender?: ChatMessageBase["sender"];
  senderType?: ChatMessageBase["senderType"];
  /** LLM prompt role - ContextManager derives it from senderType on add. */
  role?: Message["role"];
  // Orchestration / routing
  roomId?: string;
  priority?: number;
  suppressAIResponses?: boolean;
  normalizedAlias?: string;
  // Filled in by ContextManager.addMessage
  mentions?: string[];
  mentionsNormalized?: string[];
}

export interface ContextManagerConfig {
  /** Messages each room keeps before the oldest folds into its digest. */
  maxMessages: number;
}

export interface IContextManager {
  addMessage(message: ContextMessage): ContextMessage | undefined;
  getContext(limit?: number, roomId?: string): ContextMessage[];
  clear(): void;
  getConfig(): ContextManagerConfig;
  size(): number;
}
