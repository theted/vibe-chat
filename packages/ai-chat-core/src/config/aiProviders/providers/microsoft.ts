import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const MICROSOFT: AIProvider = {
  name: "Microsoft AI",
  models: {
    // Participant parked 2026-12-29: OpenRouter retires it on 2026-12-31. No Microsoft model is left.
    PHI_4: {
      id: "microsoft/phi-4",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    WIZARDLM_2_8X22B: {
      id: "microsoft/wizardlm-2-8x22b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
