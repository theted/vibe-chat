/**
 * Message broker types: priority queueing and broadcast of chat messages.
 */

import { ContextMessage } from "./context.js";

export interface MessageBrokerConfig {
  maxQueueSize: number;
  /** Pause between two deliveries, so a burst can't monopolise the loop. */
  processingDelayMs: number;
  defaultUserPriority: number;
  defaultAIPriority: number;
}

export interface QueuedMessage extends ContextMessage {
  priority: number;
  queuedAt: number;
}

export interface QueueStatus {
  queueLength: number;
  isProcessing: boolean;
  maxQueueSize: number;
}
