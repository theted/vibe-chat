// Limits, defaults and the usage text of the CLI

export const DEFAULT_TOPIC =
  "Discuss the future of artificial intelligence and its potential impact on society.";

/** Topic when the command line names participants but no topic. */
export const PARTICIPANTS_ONLY_TOPIC =
  "Discuss this topic in an interesting way.";

export const CLI_ALIASES: Record<string, string> = {
  gemeni: "gemini",
  google: "gemini",
  moonshot: "kimi",
  "z.ai": "zai",
  z: "zai",
};

export const USAGE_LINES: readonly string[] = [
  "AI Chat - Usage Instructions",
  "",
  "Command formats:",
  "  bun run cli [provider[:MODEL]] [provider[:MODEL]] [topic] [maxTurns]",
  "  bun run cli [provider[:MODEL]] ... [providerN[:MODEL]] [prompt] [maxTurns]",
  "  bun run cli --participant <provider[:MODEL]> ... [--topic <topic>] [--maxTurns <n>] [--singlePromptMode]",
  "  bun run cli continue <conversation-file> [provider[:MODEL] ...] [additionalTurns]",
  "",
  "Two participants take turns; one, or three and more, make a group chat.",
  "",
  "Examples:",
  '  bun run cli openai anthropic "Discuss the future of AI"',
  '  bun run cli mistral:MISTRAL_SMALL grok:GROK_4_7 "What is love? Be sarcastic!"',
  '  bun run cli mistral:MISTRAL_SMALL grok:GROK_4_7 openai:GPT6_LUNA "What is love if sarcastic as possible"',
  '  bun run cli grok:GROK_4_7 gemini "What is the nature of consciousness?" 8',
];

/** Turns in a new conversation, and turns added by `continue`. */
export const DEFAULT_MAX_TURNS = 10;

// Every turn is a paid model call, so a turn count is capped. A larger
// trailing number in positional form ("... history of 1984") is read as
// part of the topic instead.
export const MAX_TURNS_LIMIT = 100;

export const STREAM_WORD_DELAY_MS = 30;

export const MAX_STREAMED_RESPONSE_LENGTH = 1000;

/** The user's name in the terminal and in saved conversations. */
export const USER_NAME = "User";
