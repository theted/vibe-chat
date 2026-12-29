/**
 * Conversation files: finding, reading and writing them. Files from every
 * earlier version must keep loading.
 */

import fs from "fs";
import path from "path";
import {
  formatConversation,
  loadConversationFromFile,
  saveConversationToFile,
} from "@ai-chat/core";
import { USER_NAME } from "@/config/constants.js";
import type { ConversationEntry } from "@/types/cli.js";
import { getSpeakerName, type SavedMessage } from "./savedMessage.js";

interface SavedConversation {
  filePath: string;
  topic: string;
  entries: ConversationEntry[];
  metadata: Record<string, unknown>;
}

/** Tries the path as given, then the folder conversations are saved in. */
const resolveConversationPath = (file: string): string => {
  const asGiven = path.resolve(file);
  const inConversations = path.join(process.cwd(), "conversations", file);
  return !fs.existsSync(asGiven) && fs.existsSync(inConversations)
    ? inConversations
    : asGiven;
};

/** An unreadable time must not keep a conversation from loading. */
const toIsoTime = (timestamp: SavedMessage["timestamp"]): string => {
  const time = new Date(timestamp || Date.now());
  return (Number.isNaN(time.getTime()) ? new Date() : time).toISOString();
};

const toEntry = (message: SavedMessage): ConversationEntry => {
  const from = getSpeakerName(message);
  return {
    from,
    role: from === USER_NAME ? "user" : "assistant",
    content: message.content,
    timestamp: toIsoTime(message.timestamp),
  };
};

/**
 * Loads a saved conversation.
 * @throws when the file is missing or isn't JSON
 */
export const loadConversation = (file: string): SavedConversation => {
  const filePath = resolveConversationPath(file);
  console.log(`Loading conversation from ${filePath}`);
  const { topic, messages, metadata } = loadConversationFromFile(filePath);
  const savedMessages: SavedMessage[] = messages ?? [];
  return {
    filePath,
    topic: topic || "Continued conversation",
    entries: savedMessages.map(toEntry),
    metadata: metadata ?? {},
  };
};

/** Prints a finished conversation under a heading and saves it to a file. */
export const printAndSave = (
  heading: string,
  topic: string,
  entries: ConversationEntry[],
  metadata: Record<string, unknown>,
): void => {
  // play.ts and `continue` go by `from`; without it a reply is nobody's
  const messages = entries.map(({ from, role, content, timestamp }) => ({
    from,
    role,
    content,
    timestamp: Date.parse(timestamp),
  }));
  console.log(`\n${heading}:`);
  console.log(formatConversation(messages));
  saveConversationToFile(messages, topic, metadata);
};
