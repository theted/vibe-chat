import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const BYTEDANCE: AIProvider = {
  name: "ByteDance",
  models: {
    SEED_2_1_TURBO: model("bytedance-seed/seed-2-1-turbo"),
    SEED_2_0_LITE: model("bytedance-seed/seed-2.0-lite"),
    SEED_2_0_MINI: model("bytedance-seed/seed-2.0-mini"),
    SEED_1_6_FLASH: model("bytedance-seed/seed-1.6-flash"),
    SEED_1_6: model("bytedance-seed/seed-1.6"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
