import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const SAKANA: AIProvider = {
  name: "Sakana AI",
  models: {
    SAKANA_NAMAZU: {
      id: "sakana/sakana-namazu",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Fugu is a learned multi-agent orchestrator. OpenRouter lists no
    // temperature or max_tokens support for it and ignores unsupported params.
    FUGU_ULTRA_V2: {
      id: "sakana/fugu-ultra-v2",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    FUGU_MAX: {
      id: "sakana/fugu-max",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
