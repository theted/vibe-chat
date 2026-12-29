/**
 * Parses the command line. Three forms: `continue <file> …`, flags
 * (`--participant …`), and positional (`provider provider topic turns`).
 */

import { AI_PROVIDERS } from "@ai-chat/core";
import {
  DEFAULT_MAX_TURNS,
  DEFAULT_TOPIC,
  MAX_TURNS_LIMIT,
  PARTICIPANTS_ONLY_TOPIC,
  USAGE_LINES,
} from "@/config/constants.js";
import type {
  ContinueArgs,
  ParsedArgs,
  ParticipantConfig,
  StartArgs,
} from "@/types/cli.js";
import { getErrorMessage } from "./errors.js";
import { isParticipant, parseParticipant } from "./participants.js";

const HELP_FLAGS = ["--help", "-h"];

const DEFAULT_PARTICIPANTS: ParticipantConfig[] = [
  { provider: "openai", model: null },
  { provider: "anthropic", model: null },
];

const displayUsage = (): void => {
  const providers = Object.entries(AI_PROVIDERS);
  const lines = [
    ...USAGE_LINES,
    "\nSupported providers and models:",
    ...providers.flatMap(([providerKey, { name, models }]) => [
      `\n${name} (${providerKey.toLowerCase()}):`,
      ...Object.entries(models).map(
        ([modelKey, { id }]) => `  - ${modelKey} (${id})`,
      ),
    ]),
    "\nEnvironment variables required in .env file:",
    ...providers.map(
      ([, { apiKeyEnvVar, name }]) => `  - ${apiKeyEnvVar} (for ${name})`,
    ),
  ];
  console.log(lines.join("\n"));
};

/**
 * A turn count from the command line: a whole number from 1 to
 * MAX_TURNS_LIMIT, or null for anything else.
 */
export const parseTurnCount = (value: string | undefined): number | null => {
  if (!value || !/^\d+$/.test(value)) return null;
  const turns = Number(value);
  return turns >= 1 && turns <= MAX_TURNS_LIMIT ? turns : null;
};

/** Takes a trailing turn count off the arguments, when there is one. */
const splitTurnCount = (
  args: string[],
): { rest: string[]; turns: number | null } => {
  const turns = parseTurnCount(args[args.length - 1]);
  return { rest: turns === null ? args : args.slice(0, -1), turns };
};

const parsePositionalArgs = (args: string[]): StartArgs => {
  const topicStart = args.findIndex((arg) => !isParticipant(arg));
  const participantCount = topicStart === -1 ? args.length : topicStart;
  const participants = args.slice(0, participantCount).map(parseParticipant);

  // The first topic word is never the turn count: a lone number is the topic
  const [firstWord, ...otherWords] = args.slice(participantCount);
  const { rest, turns } = splitTurnCount(otherWords);

  return {
    command: "start",
    participants: participants.length > 0 ? participants : DEFAULT_PARTICIPANTS,
    topic:
      firstWord === undefined
        ? PARTICIPANTS_ONLY_TOPIC
        : [firstWord, ...rest].join(" "),
    maxTurns: turns ?? DEFAULT_MAX_TURNS,
    singlePromptMode: participants.length === 1 || participants.length > 2,
  };
};

const parseMaxTurnsFlag = (value: string): number => {
  const turns = parseTurnCount(value);
  if (turns === null) {
    console.warn(
      `--maxTurns must be 1-${MAX_TURNS_LIMIT}; got "${value}", using ${DEFAULT_MAX_TURNS}.`,
    );
  }
  return turns ?? DEFAULT_MAX_TURNS;
};

const parseFlags = (args: string[]): StartArgs => {
  const participants: ParticipantConfig[] = [];
  let topic = DEFAULT_TOPIC;
  let maxTurns = DEFAULT_MAX_TURNS;
  let singlePromptMode = false;

  const remaining = [...args];
  const takeValue = (flag: string): string => {
    const value = remaining.shift();
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`${flag} needs a value.`);
    }
    return value;
  };

  while (remaining.length > 0) {
    const flag = remaining.shift();
    switch (flag) {
      case "--participant":
        participants.push(parseParticipant(takeValue(flag)));
        break;
      case "--topic":
        topic = takeValue(flag);
        break;
      case "--maxTurns":
        maxTurns = parseMaxTurnsFlag(takeValue(flag));
        break;
      case "--singlePromptMode":
        singlePromptMode = true;
        break;
      default:
        // Ignoring it would start a paid conversation nobody asked for
        throw new Error(`Unexpected argument "${flag}".`);
    }
  }

  return {
    command: "start",
    participants: participants.length > 0 ? participants : DEFAULT_PARTICIPANTS,
    topic,
    maxTurns,
    singlePromptMode,
  };
};

const parseContinueArgs = (args: string[]): ContinueArgs | null => {
  const [conversationFile, ...others] = args;
  if (!conversationFile) {
    console.error(
      "Usage: bun run cli continue <conversation-file> [provider[:MODEL] ...] [additionalTurns]",
    );
    return null;
  }

  const { rest, turns } = splitTurnCount(others);
  return {
    command: "continue",
    conversationFile,
    participants: rest.map(parseParticipant),
    additionalTurns: turns ?? DEFAULT_MAX_TURNS,
  };
};

/**
 * Parses the command line.
 * @returns what to run, or null when it only had to print usage or a mistake
 */
export const parseArgs = (
  args: string[] = process.argv.slice(2),
): ParsedArgs | null => {
  if (args.length === 0 || args.some((arg) => HELP_FLAGS.includes(arg))) {
    displayUsage();
    return null;
  }
  if (args[0].toLowerCase() === "continue") {
    return parseContinueArgs(args.slice(1));
  }
  if (!args[0].startsWith("--")) return parsePositionalArgs(args);

  try {
    return parseFlags(args);
  } catch (error) {
    console.error(`${getErrorMessage(error)} Run with --help for usage.`);
    return null;
  }
};
