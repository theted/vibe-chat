/**
 * Message Broker - Delivers messages to the orchestrator one at a time, in
 * priority order (people before AIs).
 *
 * Events:
 * - "message-ready" (QueuedMessage): the message's turn to be handled.
 * - "message-error" ({ message, error }): a "message-ready" listener threw.
 */

import { EventEmitter } from "events";
import type { ContextMessage } from "@/types/orchestrator.js";
import { MESSAGE_PRIORITY } from "./constants.js";

type MessageBrokerConfig = {
  maxQueueSize: number;
  /** Pause between two deliveries, so a burst can't monopolise the loop. */
  processingDelayMs: number;
};

type QueuedMessage = ContextMessage & {
  priority: number;
  queuedAt: number;
};

type QueueStatus = {
  queueLength: number;
  isProcessing: boolean;
  maxQueueSize: number;
};

const DEFAULT_CONFIG: MessageBrokerConfig = {
  maxQueueSize: 1000,
  processingDelayMs: 10,
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const MESSAGE_ID_RADIX = 36;
const MESSAGE_ID_SUFFIX_LENGTH = 9;

const generateMessageId = (): string =>
  `msg_${Date.now()}_${Math.random()
    .toString(MESSAGE_ID_RADIX)
    .slice(2, 2 + MESSAGE_ID_SUFFIX_LENGTH)}`;

export class MessageBroker extends EventEmitter {
  private messageQueue: QueuedMessage[] = [];
  private isProcessing = false;
  private config: MessageBrokerConfig;

  constructor(config?: Partial<MessageBrokerConfig>) {
    super();
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Queue a message for delivery. A message that arrives while the queue is
   * full is dropped (and logged): refusing one message beats growing without
   * bound when nothing is draining the queue.
   */
  enqueueMessage(message: ContextMessage): void {
    if (this.messageQueue.length >= this.config.maxQueueSize) {
      console.error(
        `[MessageBroker] Queue is full (${this.config.maxQueueSize}); dropping a message from ${message.sender ?? "unknown"}`,
      );
      return;
    }

    this.insertByPriority({
      ...message,
      timestamp: message.timestamp || Date.now(),
      id: message.id || generateMessageId(),
      // A person's message always goes first; an AI's carries its own
      // priority (a reply to a person outranks background chatter)
      priority:
        message.senderType === "user"
          ? MESSAGE_PRIORITY.USER
          : (message.priority ?? MESSAGE_PRIORITY.AI_BACKGROUND),
      queuedAt: Date.now(),
    });

    void this.processQueue();
  }

  /**
   * Deliver queued messages until the queue is empty. Never rejects: a
   * listener that throws is reported as "message-error" and the loop moves
   * on, and `isProcessing` is always cleared, so one bad message can't stop
   * every later one from being delivered.
   */
  private async processQueue(): Promise<void> {
    if (this.isProcessing) return;

    this.isProcessing = true;
    try {
      let message = this.messageQueue.shift();
      while (message) {
        this.deliver(message);
        await sleep(this.config.processingDelayMs);
        message = this.messageQueue.shift();
      }
    } finally {
      this.isProcessing = false;
    }
  }

  getQueueStatus(): QueueStatus {
    return {
      queueLength: this.messageQueue.length,
      isProcessing: this.isProcessing,
      maxQueueSize: this.config.maxQueueSize,
    };
  }

  clearQueue(): void {
    this.messageQueue = [];
  }

  private deliver(message: QueuedMessage): void {
    try {
      this.emit("message-ready", message);
    } catch (error) {
      this.reportError(message, error);
    }
  }

  /**
   * Tell whoever listens that a message could not be handled. Never emits
   * "error": with no listener for it EventEmitter throws, which is how the
   * loop used to stop for good.
   */
  private reportError(message: QueuedMessage, error: unknown): void {
    try {
      if (this.emit("message-error", { message, error })) return;
    } catch (listenerError) {
      console.error(
        "[MessageBroker] A message-error listener threw:",
        listenerError,
      );
    }
    console.error(
      `[MessageBroker] Failed to handle message ${message.id}:`,
      error,
    );
  }

  /** Higher priority first; equal priorities keep arrival order. */
  private insertByPriority(message: QueuedMessage): void {
    const index = this.messageQueue.findIndex(
      (queued) => message.priority > queued.priority,
    );
    if (index === -1) {
      this.messageQueue.push(message);
    } else {
      this.messageQueue.splice(index, 0, message);
    }
  }
}
