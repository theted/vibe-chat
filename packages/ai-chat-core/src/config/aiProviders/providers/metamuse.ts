import { model } from "@/config/aiProviders/model.js";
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
    WONDER: model("meta/muse-wonder"),
    // Muse Ember added 2026-11-23 from OpenRouter's catalog.
    EMBER: model("meta/muse-ember"),
    // Muse Ember 1.1 added 2026-12-17: Ember's successor, on OpenRouter since 2026-12-08.
    // Ember itself is still served, so both stay.
    EMBER_1_1: model("meta/muse-ember-1.1"),
    // Muse Glimmer 1.5 added 2026-12-22: the 30B open-weight Muse, on OpenRouter since 2026-12-18.
    GLIMMER_1_5: model("meta/muse-glimmer-1.5"),
    SPARK_1_3: model("meta/muse-spark-1.3"),
    // Muse Spark Open added 2026-12-17: the open-weight, coding-tuned Spark.
    SPARK_OPEN: model("meta/muse-spark-open"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
