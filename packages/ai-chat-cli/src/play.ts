/**
 * Conversation Playback (Terminal)
 *
 * Usage:
 *   bun dist/play.js conversations/2025-09-10T17-44-19-366Z-we-re-stoned-bro-s.json
 *
 * Plays a saved conversation JSON as a live chat with typing animation.
 * - Small delay between keystrokes (typing simulation)
 * - Small delay between messages
 * - Each speaker has a distinct color; only the bracketed name is colored
 */

import fs from "fs";
import path from "path";
import { setTimeout as sleep } from "timers/promises";
import {
  getSpeakerName,
  type SavedMessage,
} from "@/conversation/savedMessage.js";
import { getErrorMessage } from "@/utils/errors.js";

// Typing and pacing configuration
const TYPING_DELAY_MS = Number(process.env.PLAY_TYPING_DELAY_MS || 8); // per char
const BETWEEN_MESSAGES_MS = Number(process.env.PLAY_BETWEEN_MESSAGES_MS || 500);

interface PlayableConversation {
  topic?: string;
  messages: SavedMessage[];
}

const ANSI_RESET = "\x1b[0m";
const ANSI_COLORS = [
  "\x1b[36m", // cyan
  "\x1b[35m", // magenta
  "\x1b[34m", // blue
  "\x1b[32m", // green
  "\x1b[33m", // yellow
  "\x1b[31m", // red
  "\x1b[96m", // bright cyan
  "\x1b[95m", // bright magenta
  "\x1b[94m", // bright blue
  "\x1b[92m", // bright green
  "\x1b[93m", // bright yellow
  "\x1b[91m", // bright red
];

const hashString = (str: string): number => {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const colorForName = (name: string): string =>
  ANSI_COLORS[hashString(name) % ANSI_COLORS.length];

const typeOut = async (text: string): Promise<void> => {
  // By code point: half an emoji prints as garbage
  for (const character of text) {
    process.stdout.write(character);
    await sleep(TYPING_DELAY_MS);
  }
};

const loadConversation = (filePath: string): PlayableConversation => {
  const { topic, messages } = JSON.parse(
    fs.readFileSync(filePath, "utf8"),
  ) as Partial<PlayableConversation>;
  if (!Array.isArray(messages)) {
    throw new Error("Invalid conversation file: missing messages array.");
  }
  return { topic, messages };
};

const playConversation = async (filePath: string): Promise<void> => {
  const { topic, messages } = loadConversation(filePath);
  console.log(`\nPlaying conversation: ${path.basename(filePath)}`);
  if (topic) console.log(`Topic: ${topic}`);
  console.log("");

  for (const message of messages) {
    const speaker = getSpeakerName(message);
    process.stdout.write(`${colorForName(speaker)}[${speaker}]${ANSI_RESET} `);
    await typeOut(message.content || "");
    process.stdout.write("\n");
    await sleep(BETWEEN_MESSAGES_MS);
  }

  console.log("\nPlayback finished.\n");
};

const main = async (): Promise<void> => {
  const fileArg = process.argv[2];
  if (!fileArg) {
    console.error("Usage: bun dist/play.js <path-to-conversation.json>");
    process.exit(1);
  }

  const resolved = path.resolve(process.cwd(), fileArg);
  if (!fs.existsSync(resolved)) {
    console.error(`File not found: ${resolved}`);
    process.exit(1);
  }

  try {
    await playConversation(resolved);
  } catch (err) {
    console.error(`Playback error: ${getErrorMessage(err)}`);
    process.exit(1);
  }
};

main();
