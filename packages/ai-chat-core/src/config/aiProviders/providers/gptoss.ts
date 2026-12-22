import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1
// Separate from OPENAI, which calls OpenAI's own API: that doesn't serve the
// open-weight models. Services are looked up by provider name, so this one
// needs a distinct name; its participants still group under "OpenAI" in the UI.

export const GPT_OSS: AIProvider = {
  name: "OpenAI gpt-oss",
  models: {
    // Added 2026-12-22 from OpenRouter's catalog.
    GPT_OSS_120B: {
      id: "openai/gpt-oss-120b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
