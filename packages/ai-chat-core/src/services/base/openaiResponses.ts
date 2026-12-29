/**
 * OpenAI's Responses API: what goes out for a model, and how its answer is
 * read. Models opt in with `useResponsesApi`.
 */

import type OpenAI from "openai";
import type { AIModel, OpenAIMessage } from "@/types/index.js";
import { ServiceAPIError } from "@/types/services.js";

/**
 * Unlike chat completions there is no default token limit. Temperature is
 * sent only when the model declares one: OpenAI's reasoning models (o3,
 * o4-mini, gpt-5-mini) reject any value.
 */
export const buildResponsesPayload = (
  { id, temperature, maxTokens }: AIModel,
  messages: OpenAIMessage[],
): OpenAI.Responses.ResponseCreateParamsNonStreaming => ({
  model: id,
  input: messages,
  ...(temperature === undefined ? {} : { temperature }),
  ...(maxTokens ? { max_output_tokens: maxTokens } : {}),
});

/** One entry of `output`, as much as we read of it. */
type OutputItem = {
  type?: string;
  content?: { type?: string; text?: string; content?: { text?: string } }[];
};

/**
 * What we read of a response. Looser than the SDK's type, because the SDK
 * fills in `output_text` only when the body calls itself a "response", and a
 * gateway's may not.
 */
type ResponsesResult = { output_text?: string; output?: OutputItem[] };

/**
 * The reply in a Responses API response.
 *
 * @throws {ServiceAPIError} when there is no text in it
 */
export const readResponsesText = (
  response: ResponsesResult,
  serviceName: string,
): string => {
  const outputText = response?.output_text?.trim();
  if (outputText) return outputText;

  const text = (response?.output ?? [])
    .flatMap((item) => item?.content ?? [])
    .map((block) => block?.text || block?.content?.text)
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean)
    .join("\n");
  if (text) return text;

  throw new ServiceAPIError(
    "Invalid API response: missing content",
    serviceName,
    undefined,
    response,
  );
};
