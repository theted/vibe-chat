/**
 * Common message formatting helpers for provider services
 */

import type {
  Message,
  OpenAIMessage,
  ChatFormattingOptions,
} from "@/types/index.js";

/**
 * Map internal messages to OpenAI-compatible chat messages
 * @param messages - Array of message objects
 * @param options - Formatting options
 * @returns Array of OpenAI-compatible messages
 */
export const mapToOpenAIChat = (
  messages: Message[],
  { includeSystem = true }: ChatFormattingOptions = {},
): OpenAIMessage[] =>
  messages
    .filter((m) => (includeSystem ? true : m.role !== "system"))
    .map((m) => ({ role: m.role, content: m.content }));
