import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const BAIDU: AIProvider = {
  name: "Baidu",
  models: {
    ERNIE_5_5_FLASH_PREVIEW: model("baidu/ernie-5.5-flash-preview"),
    // ERNIE-Light-DT-1.0 added 2026-12-17 from OpenRouter's catalog (listed 2026-11-10).
    ERNIE_LIGHT_DT_1_0: model("baidu/ernie-light-dt-1.0-intl"),
    ERNIE_4_5_VL_424B_A47B: model("baidu/ernie-4.5-vl-424b-a47b"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
