import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const UNBIASED: AIProvider = {
  name: "Unbiased",
  models: {
    // Pareto is a composite: it routes each request across several frontier and
    // open-source models rather than serving one set of weights.
    // Participant parked 2026-12-17: pareto-26.10 is gone (404) and OpenRouter lists no
    // dated successor; ~unbiased/pareto-latest has no endpoints either.
    PARETO: {
      // OpenRouter renamed unbiased/pareto to dated releases on 2026-10-13.
      // Moved from pareto-26.9 to 26.10 on 2026-11-23.
      id: "unbiased/pareto-26.10",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
