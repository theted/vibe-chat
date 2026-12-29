import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const MINIMAX: AIProvider = {
  name: "MiniMax",
  models: {
    MINIMAX_M4: model("minimax/minimax-m4"),
    // M3.1 Flash added 2026-11-23 from OpenRouter's catalog. A fast tier, so M3 stays the default.
    MINIMAX_M3_1_FLASH: model("minimax/minimax-m3.1-flash"),
    MINIMAX_M3: model("minimax/minimax-m3"),
    MINIMAX_M2_7: model("minimax/minimax-m2.7"),
    // M2.5 added 2026-12-22: an older open-weight model OpenRouter still serves.
    MINIMAX_M2_5: model("minimax/minimax-m2.5"),
    MINIMAX_M2_1: model("minimax/minimax-m2.1"),
    MINIMAX_M2: model("minimax/minimax-m2"),
    MINIMAX_M1: model("minimax/minimax-m1"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
