/**
 * @Chat in the terminal: answers messages that mention it by running the
 * scripts/run-mcp-chat script in a process of its own.
 */

import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { promisify } from "util";
import type { ConversationEntry, InternalResponder } from "@/types/cli.js";
import { getErrorMessage } from "@/utils/errors.js";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ANSWER_SCRIPT = path.resolve(
  MODULE_DIR,
  "../dist/scripts/run-mcp-chat.js",
);
const ANSWER_TIMEOUT_MS = 15_000;
/** A mention; the rest of the message is the question. */
const MENTION_REGEX = /@Chat\b[\s,:-]*([\s\S]*)/i;

const runScript = promisify(execFile);

const askChat = async (question: string): Promise<string> => {
  try {
    const { stdout } = await runScript(
      process.execPath,
      [ANSWER_SCRIPT, "--question", question],
      { cwd: path.dirname(ANSWER_SCRIPT), timeout: ANSWER_TIMEOUT_MS },
    );
    return stdout.trim();
  } catch (error) {
    // The script explains itself on stderr; Node's message is the command line
    const { stderr } = error as { stderr?: string };
    throw stderr?.trim() ? new Error(stderr.trim()) : error;
  }
};

class ChatMCPAssistant implements InternalResponder {
  readonly name = "Chat";

  shouldHandle({ content }: ConversationEntry): boolean {
    return MENTION_REGEX.test(content);
  }

  async handleMessage({ content }: ConversationEntry): Promise<string | null> {
    const question = MENTION_REGEX.exec(content)?.[1].trim();
    if (!question) return null;

    try {
      return await askChat(question);
    } catch (error) {
      return `@${this.name}: I could not retrieve code details right now (${getErrorMessage(error)}).`;
    }
  }
}

/**
 * The internal responders this checkout can run: @Chat, or none when its
 * script is missing.
 */
export const createInternalResponders = async (): Promise<
  InternalResponder[]
> => {
  try {
    await fs.access(ANSWER_SCRIPT);
    return [new ChatMCPAssistant()];
  } catch (error) {
    console.error(
      `Warning: Chat assistant initialisation failed (${getErrorMessage(error)}).`,
    );
    return [];
  }
};
