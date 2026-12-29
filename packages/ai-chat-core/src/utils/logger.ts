/**
 * Saving CLI conversations to files, and reading them back.
 */

import fs from "fs";
import path from "path";
import type { Message } from "@/types/index.js";

interface ConversationData {
  topic: string;
  timestamp: string;
  messages: Message[];
  metadata: Record<string, unknown>;
}

/**
 * Ensure the conversations directory exists
 * @param dirPath - The directory path
 */
export const ensureDirectoryExists = (dirPath: string): void => {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
};

/**
 * Save a conversation to a file
 * @param conversationHistory - The conversation history
 * @param topic - The conversation topic or initial message
 * @param metadata - Additional metadata to save
 * @returns The path to the saved file
 */
export const saveConversationToFile = (
  conversationHistory: Message[],
  topic: string,
  metadata: Record<string, unknown> = {},
): string => {
  const conversationsDir = path.join(process.cwd(), "conversations");
  fs.mkdirSync(conversationsDir, { recursive: true });

  const timestamp = new Date().toISOString();
  const topicSlug = topic
    .slice(0, 30)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  const filename = `${timestamp.replace(/[:.]/g, "-")}-${topicSlug}.json`;
  const filePath = path.join(conversationsDir, filename);

  const conversationData: ConversationData = {
    topic,
    timestamp,
    messages: conversationHistory,
    metadata,
  };

  fs.writeFileSync(filePath, JSON.stringify(conversationData, null, 2));
  console.log(`Conversation saved to ${filePath}`);

  return filePath;
};

/**
 * Format a conversation for display
 * @param conversationHistory - The conversation history
 * @returns The formatted conversation
 */
export const formatConversation = (conversationHistory: Message[]): string =>
  conversationHistory
    .map((msg) => `[${msg.role}]: ${msg.content}`)
    .join("\n\n");

/**
 * Load a conversation from a file
 * @param filePath - The path to the conversation file
 * @returns The conversation data
 */
export const loadConversationFromFile = (
  filePath: string,
): ConversationData => {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Conversation file not found: ${filePath}`);
  }

  const fileContent = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(fileContent) as ConversationData;
};
