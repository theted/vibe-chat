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
    // Muse Ember 1.1 added 2026-12-17: Ember's successor, on OpenRouter since 2026-12-08.
    // Ember itself is still served, so both stay.
    EMBER_1_1: {
      id: "meta/muse-ember-1.1",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Muse Glimmer 1.5 added 2026-12-22: the 30B open-weight Muse, on OpenRouter since 2026-12-18.
    GLIMMER_1_5: {
      id: "meta/muse-glimmer-1.5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    SPARK_1_3: {
      id: "meta/muse-spark-1.3",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Muse Spark Open added 2026-12-17: the open-weight, coding-tuned Spark.
    SPARK_OPEN: {
      id: "meta/muse-spark-open",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
