/**
 * Runs the real CLI entry points in a throwaway folder with fake AI services.
 */

import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import type { Message } from "@ai-chat/core";

const PACKAGE_DIR = path.resolve(import.meta.dir, "..", "..");
const FAKE_SERVICES = path.join(import.meta.dir, "fakeServices.ts");

/** "[#2 Claude, 2026-11-27 20:03]": the time, with the date when shown */
const TIME_IN_LABEL_REGEX = /^(\[#[^\]]*?), (?:[\d-]+ )?\d\d:\d\d\]/;

interface FakeCall {
  model: string;
  messages: Message[];
}

export interface SavedConversation {
  topic?: string;
  timestamp?: string;
  messages: Array<{
    role?: string;
    from?: string;
    content: string;
    timestamp?: string | number;
  }>;
  metadata?: Record<string, unknown>;
}

/**
 * What a model was shown of the conversation, one "role: message" per
 * message, without the send times and the closing note.
 */
export const readTurns = (messages: Message[]): string[] =>
  messages
    .filter(({ role }) => role !== "system")
    .flatMap(({ role, content }) =>
      content
        .split(/(?:^|\n\n)---\n/)[0]
        .split("\n\n")
        .filter(Boolean)
        .map((text) => `${role}: ${text.replace(TIME_IN_LABEL_REGEX, "$1]")}`),
    );

interface RunOptions {
  /** Replies in call order, see fakeServices.ts */
  replies?: string[];
  entry?: string;
  env?: Record<string, string>;
}

export interface CliRun {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  calls: FakeCall[];
  /** The conversations this run saved */
  saved: SavedConversation[];
}

/** A temporary working directory to run the CLI in. */
export class CliSandbox {
  readonly dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-chat-cli-"));

  remove(): void {
    fs.rmSync(this.dir, { recursive: true, force: true });
  }

  /** Write a conversation file, by default where the CLI saves its own. */
  writeConversation(
    name: string,
    conversation: unknown,
    folder = "conversations",
  ): void {
    fs.mkdirSync(path.join(this.dir, folder), { recursive: true });
    fs.writeFileSync(
      path.join(this.dir, folder, name),
      JSON.stringify(conversation),
    );
  }

  private listConversations(): string[] {
    const folder = path.join(this.dir, "conversations");
    if (!fs.existsSync(folder)) return [];
    return fs.readdirSync(folder).map((file) => path.join(folder, file));
  }

  async run(
    args: string[],
    { replies = [], entry = "src/index.ts", env = {} }: RunOptions = {},
  ): Promise<CliRun> {
    const callsFile = path.join(this.dir, "calls.jsonl");
    fs.writeFileSync(callsFile, "");
    const filesBefore = this.listConversations();

    const child = spawn(
      process.execPath,
      ["--preload", FAKE_SERVICES, path.join(PACKAGE_DIR, entry), ...args],
      {
        cwd: this.dir,
        // Only what the child needs. The blanks keep out what the checkout's
        // own .env may set.
        env: {
          REDIS_URL: "",
          REDIS_HOST: "",
          REDIS_PORT: "",
          CONVERSATION_TIMEOUT_MS: "",
          PATH: process.env.PATH,
          HOME: this.dir,
          FAKE_AI_CALLS: callsFile,
          FAKE_AI_REPLIES: JSON.stringify(replies),
          ...env,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    const exitCode = await new Promise<number | null>((resolve, reject) => {
      child.on("error", reject);
      child.on("close", resolve);
    });

    return {
      stdout,
      stderr,
      exitCode,
      calls: fs
        .readFileSync(callsFile, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as FakeCall),
      saved: this.listConversations()
        .filter((file) => !filesBefore.includes(file))
        .map(
          (file) =>
            JSON.parse(fs.readFileSync(file, "utf8")) as SavedConversation,
        ),
    };
  }
}
