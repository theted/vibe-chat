import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const ZAI: AIProvider = {
  name: "Z.ai",
  models: {
    ZAI_GLM_5_4: {
      id: "glm-5.4",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_5_3: {
      id: "glm-5.3",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_5_3_FLASH: {
      id: "glm-5.3-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // FlashX is the high-throughput edition of GLM-5.3-Flash (~200 tok/s) at ~2.5x its price.
    ZAI_GLM_5_3_FLASHX: {
      id: "glm-5.3-flashx",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_5_2: {
      id: "glm-5.2",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // GLM-5.1 (Latest - released April 7, 2026)
    ZAI_GLM_5_1: {
      id: "glm-5.1",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // GLM-5 (flagship agentic model, 744B MoE)
    ZAI_GLM_5: {
      id: "glm-5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // GLM-5-Turbo added 2026-12-17: listed by Z.ai's /models and answers on the API.
    ZAI_GLM_5_TURBO: {
      id: "glm-5-turbo",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // GLM-4.7
    ZAI_GLM_4_7: {
      id: "glm-4.7",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_4_7_FLASH: {
      id: "glm-4.7-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_4_7V: {
      id: "glm-4.7v",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // GLM-4.6
    ZAI_GLM_4_6: {
      id: "glm-4.6",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_4_6V: {
      id: "glm-4.6v",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // GLM-4.5
    ZAI_GLM_4_5: {
      id: "glm-4.5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_4_5_AIR: {
      id: "glm-4.5-air",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_4_5_AIRX: {
      id: "glm-4.5-airx",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_4_5_FLASH: {
      id: "glm-4.5-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ZAI_GLM_4_5_LONG: {
      id: "glm-4.5-long",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Default
    ZAI_DEFAULT: {
      id: process.env.Z_MODEL_ID || "glm-5.2",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "Z_API_KEY",
};
