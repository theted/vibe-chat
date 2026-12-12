import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const HUGGINGFACE: AIProvider = {
  name: "Hugging Face",
  models: {
    ZEPHYR_141B_A35B: {
      id: "huggingface/zephyr-141b-a35b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZEPHYR_7B_BETA: {
      id: "huggingface/zephyr-7b-beta",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
