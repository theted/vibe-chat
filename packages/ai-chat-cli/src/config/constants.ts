// Global constants and shared strings

export const DEFAULT_TOPIC =
  "Discuss the future of artificial intelligence and its potential impact on society.";

export const CLI_ALIASES: Record<string, string> = {
  gemeni: "gemini",
  google: "gemini",
  moonshot: "kimi",
  "z.ai": "zai",
  z: "zai",
} as const;

export const USAGE_LINES: readonly string[] = [
  "AI Chat - Usage Instructions",
  "",
  "Command formats:",
  "  npm start [provider[:MODEL]] [provider[:MODEL]] [topic] [maxTurns]",
  "  npm start [provider[:MODEL]] ... [providerN[:MODEL]] [prompt] [maxTurns]",
  "",
  "Examples:",
  '  npm start openai anthropic "Discuss the future of AI"',
  '  npm start mistral:MISTRAL_SMALL grok:GROK_4_3 "What is love? Be sarcastic!"',
  '  npm start mistral:MISTRAL_SMALL grok:GROK_4_3 openai:GPT4O "What is love if sarcastic as possible"',
  '  npm start grok:GROK_4_3 gemini "What is the nature of consciousness?" 8',
] as const;

export const DEFAULT_MAX_TURNS = 10;

export const DEFAULT_ADDITIONAL_TURNS = DEFAULT_MAX_TURNS;
// Every turn is a paid model call, so a turn count is capped. A larger
// trailing number in positional form ("... history of 1984") is read as
// part of the topic instead.
export const MAX_TURNS_LIMIT = 100;

export const STREAM_WORD_DELAY_MS = 30;

export const MAX_STREAMED_RESPONSE_LENGTH = 1000;
