import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const NEXAGI: AIProvider = {
  name: "Nex AGI",
  models: {
    // Nex-N2.6 added 2026-11-23 from OpenRouter's catalog as the new provider default.
    // All three participants parked 2026-12-17: OpenRouter's catalog has no nex-agi
    // models any more and every id answers 404.
    NEX_N2_6: {
      id: "nex-agi/nex-n2.6",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    NEX_N2_5_PRO: {
      id: "nex-agi/nex-n2.5-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    NEX_N2_5_MINI: {
      id: "nex-agi/nex-n2.5-mini",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // nex-n2.5-pro:free and nex-n2.5-mini:free serve the same weights as the paid
    // ids above, so they would be indistinguishable bots — not added.
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
