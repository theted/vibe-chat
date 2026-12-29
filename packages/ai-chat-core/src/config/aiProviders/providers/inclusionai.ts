import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const INCLUSIONAI: AIProvider = {
  name: "InclusionAI",
  models: {
    // Listed first so it is the default since 2026-12-29, when 3.2 Flash was parked.
    LING_3_2_AIR: model("inclusionai/ling-3.2-air"),
    // Participant parked 2026-12-29: OpenRouter retires it on 2027-01-04.
    LING_3_2_FLASH: model("inclusionai/ling-3.2-flash"),
    // Released 2026-10-02.
    LING_3_1_FLASH: model("inclusionai/ling-3.1-flash"),
    // Participant parked 2026-12-17: OpenRouter no longer serves it (404).
    LING_3_0_FLASH_VL: model("inclusionai/ling-3.0-flash-vl"),
    // Participant parked 2026-12-29: OpenRouter no longer serves it (404).
    LING_3_0_FLASH: model("inclusionai/ling-3.0-flash"),
    // ling-3.0-flash-fin (finance) and ling-3.0-flash-sante (health) are
    // domain-tuned siblings — narrow for open chat, so they are not added.
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
