import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const TENCENT: AIProvider = {
  name: "Tencent",
  models: {
    // Hy4 and Hy4 Flash added 2026-11-23 from OpenRouter's catalog.
    HY4: model("tencent/hy4"),
    // tencent/hy4.1-flash tried 2026-12-29 and left out: 3 of 7 test calls came back empty or timed
    // out, depending on the host OpenRouter picked. Worth another try at the next refresh.
    HY4_FLASH: model("tencent/hy4-flash"),
    // Participant parked 2026-12-17: OpenRouter no longer serves it (404). Hy4 replaces it.
    HY3: model("tencent/hy3"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
