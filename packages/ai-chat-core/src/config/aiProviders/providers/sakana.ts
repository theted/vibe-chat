import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const SAKANA: AIProvider = {
  name: "Sakana AI",
  models: {
    SAKANA_NAMAZU: model("sakana/sakana-namazu"),
    // Fugu is a learned multi-agent orchestrator. OpenRouter lists no
    // temperature or max_tokens support for it and ignores unsupported params.
    FUGU_ULTRA_V2: model("sakana/fugu-ultra-v2", { temperature: null }),
    FUGU_MAX: model("sakana/fugu-max", { temperature: null }),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
