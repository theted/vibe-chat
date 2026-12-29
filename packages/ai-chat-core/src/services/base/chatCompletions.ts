/**
 * The chat-completions format most providers speak: what goes out for a
 * model, and how its answer is read.
 */

import type OpenAI from "openai";
import { describeAPIError } from "./apiErrors.js";
import { DEFAULT_MAX_TOKENS } from "@/config/aiProviders/constants.js";
import type { AIModel, OpenAIMessage } from "@/types/index.js";
import { ServiceAPIError } from "@/types/services.js";

/**
 * A model that declares no temperature sends none and gets the provider's
 * default, as on the Responses path and for Anthropic. Several models reject
 * the parameter outright.
 */
export const buildChatPayload = (
  { id, temperature, maxTokens = DEFAULT_MAX_TOKENS }: AIModel,
  messages: OpenAIMessage[],
): OpenAI.ChatCompletionCreateParamsNonStreaming => ({
  model: id,
  messages,
  ...(temperature === undefined ? {} : { temperature }),
  max_tokens: maxTokens,
});

/**
 * The text of a chat-completions message: a string, or the text parts of a
 * content array (some providers answer in parts). Null when it is neither.
 */
const readMessageText = (content: unknown): string | null => {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return null;
  return content
    .map((part) => (typeof part === "string" ? part : part?.text))
    .filter((text) => typeof text === "string")
    .join("")
    .trim();
};

/**
 * The reply in a chat-completions response.
 *
 * @throws {ServiceAPIError} when there is no usable text, saying why
 */
export const readChatText = (
  // Some gateways (OpenRouter among them) answer 200 with an error body
  response: OpenAI.ChatCompletion & { error?: unknown },
  serviceName: string,
): string => {
  const fail = (message: string): never => {
    throw new ServiceAPIError(message, serviceName, undefined, response);
  };

  const choice = response?.choices?.[0];
  if (!choice) {
    return fail(
      response?.error
        ? `Provider returned an error: ${describeAPIError({ error: response.error })}`
        : "Invalid API response: no choices",
    );
  }

  const text = readMessageText(choice.message?.content);
  if (text === null) return fail("Invalid API response: missing content");
  return text || fail("Model returned an empty response");
};
