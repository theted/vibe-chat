import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1
// Separate from LLAMA, which targets a Llama API endpoint that doesn't serve
// Muse. Services are looked up by provider name, so this one needs a distinct
// name; its participants still group under "Meta" in the UI.

export const META_MUSE: AIProvider = {
  name: "Meta Muse",
  models: {
    // Muse Wonder added 2026-10-14 as the provider default: Meta's frontier
    // reasoning model, released 2026-10-12.
    WONDER: {
      id: "meta/muse-wonder",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Muse Ember added 2026-11-23 from OpenRouter's catalog.
    EMBER: {
      id: "meta/muse-ember",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    SPARK_1_3: {
      id: "meta/muse-spark-1.3",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
