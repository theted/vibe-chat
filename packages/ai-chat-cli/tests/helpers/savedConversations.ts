/**
 * Conversation files as earlier versions of the CLI wrote them. They must
 * keep loading.
 */

import type { SavedConversation } from "./runCli.js";

const SAVED_AT = "2025-09-10T17:44:19.366Z";

export const GPT = "OpenAI (gpt-4o)";
export const CLAUDE = "Anthropic (claude-opus-5-6)";

const PARTICIPANTS = [
  {
    providerKey: "OPENAI",
    providerAlias: "openai",
    providerName: "OpenAI",
    modelKey: "GPT4O",
    modelId: "gpt-4o",
  },
  {
    providerKey: "ANTHROPIC",
    providerAlias: "anthropic",
    providerName: "Anthropic",
    modelKey: "CLAUDE_OPUS_5_6",
    modelId: "claude-opus-5-6",
  },
];

/** 2025: speaker and ISO time per message, no role. */
export const NAMED_CONVERSATION: SavedConversation = {
  topic: "Tabs or spaces?",
  timestamp: SAVED_AT,
  messages: [
    { from: "User", content: "Tabs or spaces?", timestamp: SAVED_AT },
    { from: GPT, content: "Tabs.", timestamp: SAVED_AT },
    { from: CLAUDE, content: "Spaces.", timestamp: SAVED_AT },
    { from: GPT, content: "Why?", timestamp: SAVED_AT },
  ],
  metadata: { mode: "conversation", participants: PARTICIPANTS, maxTurns: 3 },
};

/** 2026: role and content only. */
export const NAMELESS_CONVERSATION: SavedConversation = {
  ...NAMED_CONVERSATION,
  messages: [
    { role: "user", content: "Tabs or spaces?" },
    { role: "assistant", content: "Tabs." },
    { role: "assistant", content: "Spaces." },
    { role: "assistant", content: "Why?" },
  ],
};

export const GROUP_CHAT: SavedConversation = {
  ...NAMED_CONVERSATION,
  messages: NAMED_CONVERSATION.messages.slice(1),
  metadata: {
    mode: "singlePrompt",
    participants: PARTICIPANTS,
    maxTurns: 3,
    turnsRecorded: 3,
  },
};
