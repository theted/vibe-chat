import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via Llama API (OpenAI-compatible endpoint).

export const LLAMA: AIProvider = {
  name: "Meta",
  models: {
    LLAMA_3_3_70B_INSTRUCT: {
      id: "meta-llama/llama-3.3-70b-instruct",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    LLAMA_3_3_70B_INSTRUCT_FREE: {
      id: "meta-llama/llama-3.3-70b-instruct:free",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    LLAMA_4_MAVERICK: {
      id: "meta-llama/llama-4-maverick",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    LLAMA_4_SCOUT: {
      id: "meta-llama/llama-4-scout",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "LLAMA_API_KEY",
};
