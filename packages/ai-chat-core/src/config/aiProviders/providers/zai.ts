import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

export const ZAI: AIProvider = {
  name: "Z.ai",
  models: {
    ZAI_GLM_5_4: model("glm-5.4"),
    ZAI_GLM_5_3: model("glm-5.3"),
    ZAI_GLM_5_3_FLASH: model("glm-5.3-flash"),
    // FlashX is the high-throughput edition of GLM-5.3-Flash (~200 tok/s) at ~2.5x its price.
    ZAI_GLM_5_3_FLASHX: model("glm-5.3-flashx"),
    ZAI_GLM_5_2: model("glm-5.2"),
    // GLM-5.1 (Latest - released April 7, 2026)
    ZAI_GLM_5_1: model("glm-5.1"),
    // GLM-5 (flagship agentic model, 744B MoE)
    ZAI_GLM_5: model("glm-5"),
    // GLM-5-Turbo added 2026-12-17: listed by Z.ai's /models and answers on the API.
    ZAI_GLM_5_TURBO: model("glm-5-turbo"),
    // GLM-4.7
    ZAI_GLM_4_7: model("glm-4.7"),
    ZAI_GLM_4_7_FLASH: model("glm-4.7-flash"),
    ZAI_GLM_4_7V: model("glm-4.7v"),
    // GLM-4.6
    ZAI_GLM_4_6: model("glm-4.6"),
    ZAI_GLM_4_6V: model("glm-4.6v"),
    // GLM-4.5
    ZAI_GLM_4_5: model("glm-4.5"),
    ZAI_GLM_4_5_AIR: model("glm-4.5-air"),
    ZAI_GLM_4_5_AIRX: model("glm-4.5-airx"),
    ZAI_GLM_4_5_FLASH: model("glm-4.5-flash"),
    ZAI_GLM_4_5_LONG: model("glm-4.5-long"),
    // Default
    ZAI_DEFAULT: model(process.env.Z_MODEL_ID || "glm-5.2"),
  },
  apiKeyEnvVar: "Z_API_KEY",
};
