import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const THINKING_MACHINES: AIProvider = {
  name: "Thinking Machines",
  models: {
    // Participant parked 2026-12-29: OpenRouter no longer serves it (404). Inkling 2 Small replaces it.
    INKLING_SMALL: {
      id: "thinkingmachines/inkling-small",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Inkling 2 Small and Mini added 2026-11-23 from OpenRouter's catalog. No full-size Inkling 2
    // yet, so the original Inkling stays the default.
    INKLING_2_SMALL: {
      id: "thinkingmachines/inkling-2-small",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    INKLING_2_MINI: {
      id: "thinkingmachines/inkling-2-mini",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    INKLING: {
      id: "thinkingmachines/inkling",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
