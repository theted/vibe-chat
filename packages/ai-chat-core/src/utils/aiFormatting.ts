import type { Message, OpenAIMessage } from "@/types/index.js";

/** Internal messages as OpenAI-compatible ones: role and content only. */
export const mapToOpenAIChat = (messages: Message[]): OpenAIMessage[] =>
  messages.map(({ role, content }) => ({ role, content }));
