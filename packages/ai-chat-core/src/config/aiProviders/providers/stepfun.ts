import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const STEPFUN: AIProvider = {
  name: "StepFun",
  models: {
    STEP_5: model("stepfun/step-5"),
    // Step 5 Preview added 2026-11-23 from OpenRouter's catalog. A preview, so Step 3.7 Flash
    // stays the default (see defaults.ts).
    // Participant parked 2026-12-17: the preview id is gone (404) now that Step 5 is GA.
    STEP_5_PREVIEW: model("stepfun/step-5-preview"),
    STEP_3_7_FLASH: model("stepfun/step-3.7-flash"),
    STEP_3_5_FLASH: model("stepfun/step-3.5-flash"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
