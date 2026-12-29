#!/usr/bin/env bun

/**
 * Asks @Chat one question and prints the answer.
 *
 *   bun run chat:ask "How are messages styled?" [--raw]
 *
 * The question can also be given as --question "…"; --raw lists the code it
 * was answered from.
 */

import { parseArgs } from "util";
import {
  createLocalCodeMcpServer,
  DEFAULT_CHROMA_URL,
} from "@ai-chat/mcp-assistant";
import { getErrorMessage } from "../src/utils/errors.js";
import {
  DEFAULT_PROJECT_ROOT,
  isVectorStoreUnavailable,
  loadProjectEnv,
} from "./scriptSetup.js";

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const describeStoreError = (error: unknown): string =>
  isVectorStoreUnavailable(error)
    ? `MCP embedding lookup failed: could not reach Chroma at ${
        process.env.CHROMA_URL || DEFAULT_CHROMA_URL
      }. ${getErrorMessage(error)}`
    : `MCP embedding store missing or unreadable. Run 'bun run chat:index' first. (${getErrorMessage(error)})`;

const main = async (): Promise<void> => {
  const { values: flags, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      question: { type: "string" },
      raw: { type: "boolean" },
    },
  });
  const question = (flags.question || positionals.join(" ")).trim();
  if (!question) {
    fail(
      "run-mcp-chat: A question is required. Pass it via '--question \"...\"'.",
    );
  }

  loadProjectEnv(DEFAULT_PROJECT_ROOT);
  const server = createLocalCodeMcpServer();

  try {
    await server.ensureEmbeddingStore();
  } catch (error) {
    fail(describeStoreError(error));
  }

  const { answer, contexts } = await server.answerQuestion(question);
  if (!answer) {
    console.log(`I couldn't put an answer together for "${question}".`);
    return;
  }
  console.log(answer);

  if (flags.raw && contexts?.length) {
    const references = contexts.map(
      ({ id, relativePath, startLine, endLine, score }) =>
        `[${id}] ${relativePath}:${startLine}-${endLine} (distance=${score?.toFixed(3) ?? "n/a"})`,
    );
    console.log(`\nContexts:\n${references.join("\n")}`);
  }
};

main().catch((error: unknown) =>
  fail(`run-mcp-chat failed: ${getErrorMessage(error)}`),
);
