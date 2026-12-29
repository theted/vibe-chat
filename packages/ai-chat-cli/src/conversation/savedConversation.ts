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

/** Speaker of a saved reply that doesn't say whose it was. */
const UNNAMED_SPEAKER = "Assistant";

/**
 * A message as found on disk. Files from 2025 have `from` and an ISO
 * `timestamp` but no `role`; some from 2026 have nothing but `role`.
 */
interface SavedMessage {
  role?: string;
  from?: string;
  content: string;
  timestamp?: string | number;
}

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

const toEntry = ({
  role,
  from,
  content,
  timestamp,
}: SavedMessage): ConversationEntry => {
  const isUser = from === USER_NAME || role?.toLowerCase() === "user";
  return {
    from: isUser ? USER_NAME : from || UNNAMED_SPEAKER,
    role: isUser ? "user" : "assistant",
    content,
    timestamp: new Date(timestamp || Date.now()).toISOString(),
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
  const messages = entries.map(({ role, content }) => ({ role, content }));
  console.log(`\n${heading}:`);
  console.log(formatConversation(messages));
  saveConversationToFile(messages, topic, metadata);
};
