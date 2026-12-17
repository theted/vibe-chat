import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const COHERE: AIProvider = {
  name: "Cohere",
  models: {
    NORTH_MINI_CODE_1_0: {
      id: "north-mini-code-1.0",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    C4AI_AYA_EXPANSE_32B: {
      id: "c4ai-aya-expanse-32b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-12-17: both are listed for chat by Cohere's /v1/models. Tiny Aya also
    // comes in regional variants (earth, fire, water); only the global one is added.
    C4AI_AYA_VISION_32B: {
      id: "c4ai-aya-vision-32b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    TINY_AYA_GLOBAL: {
      id: "tiny-aya-global",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    COMMAND_A_PLUS_05_2026: {
      id: "command-a-plus-05-2026",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    COMMAND_A_03_2025: {
      id: "command-a-03-2025",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    COMMAND_A_REASONING_08_2025: {
      id: "command-a-reasoning-08-2025",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    COMMAND_A_TRANSLATE_08_2025: {
      id: "command-a-translate-08-2025",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    COMMAND_A_VISION_07_2025: {
      id: "command-a-vision-07-2025",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    COMMAND_R7B_12_2024: {
      id: "command-r7b-12-2024",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    COMMAND_R_PLUS_08_2024: {
      id: "command-r-plus-08-2024",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    COMMAND_R_08_2024: {
      id: "command-r-08-2024",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "COHERE_API_KEY",
};
