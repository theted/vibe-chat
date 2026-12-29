/**
 * Conversation Screensaver
 *
 * Continuously plays random conversation files using play.js.
 * Usage:
 *   bun dist/play-screensaver.js
 *
 * Env overrides:
 *   SCREENSAVER_DELAY_MS   delay between replays (default: 1500)
 */

import { spawn, type ChildProcess } from "child_process";
import fs from "fs";
import path from "path";
import { setTimeout as sleep } from "timers/promises";
import { getErrorMessage } from "@/utils/errors.js";

const CONVERSATIONS_DIR = path.resolve(process.cwd(), "conversations");
const PLAY_SCRIPT = path.resolve(process.cwd(), "dist", "play.js");
const DELAY_MS = Number(process.env.SCREENSAVER_DELAY_MS || 1500);
const MIN_RESCAN_DELAY_MS = 1500;
/** How long a skipped playback gets to stop before it is killed. */
const KILL_AFTER_MS = 500;

// Enter is \r or \n depending on the terminal
const ENTER_KEYS = ["\r", "\n"];
const CTRL_C = "\u0003";

const listConversationFiles = (): string[] => {
  if (!fs.existsSync(CONVERSATIONS_DIR)) return [];
  return fs
    .readdirSync(CONVERSATIONS_DIR)
    .filter((file) => file.toLowerCase().endsWith(".json"))
    .map((file) => path.join(CONVERSATIONS_DIR, file));
};

const pickRandom = <T>(items: T[]): T =>
  items[Math.floor(Math.random() * items.length)];

let currentPlayback: ChildProcess | null = null;
let isSkipRequested = false;

const playFile = (filePath: string): Promise<void> =>
  new Promise((resolve) => {
    const playback = spawn("bun", [PLAY_SCRIPT, filePath], {
      stdio: "inherit",
    });
    const finish = () => {
      currentPlayback = null;
      resolve();
    };
    playback.on("exit", finish);
    playback.on("error", (error) => {
      console.error(`Could not play ${filePath}: ${getErrorMessage(error)}`);
      finish();
    });
    currentPlayback = playback;
  });

const skipPlayback = (): void => {
  isSkipRequested = true;
  const playback = currentPlayback;
  if (!playback) return;
  playback.kill();
  setTimeout(() => {
    // Still the current one: it ignored the polite request
    if (currentPlayback === playback) playback.kill("SIGKILL");
  }, KILL_AFTER_MS);
};

const stop = (): void => {
  currentPlayback?.kill();
  console.log("\nScreensaver stopped.");
  if (process.stdin.isTTY) {
    try {
      process.stdin.setRawMode(false);
    } catch {
      // Already exiting; a terminal that refuses raw-mode reset changes nothing
    }
    process.stdin.pause();
  }
  process.exit(0);
};

const listenForKeys = (): void => {
  if (!process.stdin.isTTY) return;
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on("data", (data: Buffer) => {
    const key = data.toString("utf8");
    // In raw mode the terminal sends Ctrl+C as a key, not as SIGINT
    if (key === CTRL_C) stop();
    if (ENTER_KEYS.includes(key)) skipPlayback();
  });
};

const main = async (): Promise<void> => {
  console.log("Screensaver starting. Press Enter to skip, Ctrl+C to stop.\n");
  if (!fs.existsSync(PLAY_SCRIPT)) {
    console.error(`Missing ${PLAY_SCRIPT}. Run "bun run build" first.`);
    process.exit(1);
  }

  listenForKeys();
  while (true) {
    const files = listConversationFiles();
    if (files.length === 0) {
      console.log(
        `No conversations found in ${CONVERSATIONS_DIR}. Waiting for files...`,
      );
      await sleep(Math.max(DELAY_MS, MIN_RESCAN_DELAY_MS));
      continue;
    }

    const file = pickRandom(files);
    console.log(`\nSelected: ${path.basename(file)}\n`);
    isSkipRequested = false;
    await playFile(file);
    if (!isSkipRequested) await sleep(DELAY_MS);
  }
};

process.on("SIGINT", stop);

main().catch((error: unknown) => {
  console.error(`Screensaver error: ${getErrorMessage(error)}`);
  process.exit(1);
});
