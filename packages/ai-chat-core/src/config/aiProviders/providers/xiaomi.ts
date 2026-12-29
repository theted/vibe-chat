import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const XIAOMI: AIProvider = {
  name: "Xiaomi",
  models: {
    MIMO_V2_6_PRO: model("xiaomi/mimo-v2.6-pro"),
    MIMO_V2_6_FLASH: model("xiaomi/mimo-v2.6-flash"),
    // Added 2026-12-17: an updated V2.6 Flash checkpoint (multi-teacher distillation),
    // served alongside the original.
    MIMO_V2_6_FLASH_MOPD: model("xiaomi/mimo-v2.6-flash-mopd"),
    // xiaomi/mimo-v2.6-pro-ultraspeed serves the same checkpoint as MIMO_V2_6_PRO, just
    // faster — it would be an indistinguishable bot in the room, so it is not added.
    // Both V2.5 participants parked 2026-12-17: OpenRouter no longer serves them (404).
    MIMO_V2_5_PRO: model("xiaomi/mimo-v2.5-pro"),
    MIMO_V2_5: model("xiaomi/mimo-v2.5"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
