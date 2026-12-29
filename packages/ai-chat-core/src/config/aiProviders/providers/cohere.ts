import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

export const COHERE: AIProvider = {
  name: "Cohere",
  models: {
    NORTH_MINI_CODE_1_0: model("north-mini-code-1.0"),
    C4AI_AYA_EXPANSE_32B: model("c4ai-aya-expanse-32b"),
    // Added 2026-12-17: both are listed for chat by Cohere's /v1/models. Tiny Aya also
    // comes in regional variants (earth, fire, water); only the global one is added.
    C4AI_AYA_VISION_32B: model("c4ai-aya-vision-32b"),
    TINY_AYA_GLOBAL: model("tiny-aya-global"),
    COMMAND_A_PLUS_05_2026: model("command-a-plus-05-2026"),
    COMMAND_A_03_2025: model("command-a-03-2025"),
    COMMAND_A_REASONING_08_2025: model("command-a-reasoning-08-2025"),
    COMMAND_A_TRANSLATE_08_2025: model("command-a-translate-08-2025"),
    COMMAND_A_VISION_07_2025: model("command-a-vision-07-2025"),
    COMMAND_R7B_12_2024: model("command-r7b-12-2024"),
    COMMAND_R_PLUS_08_2024: model("command-r-plus-08-2024"),
    COMMAND_R_08_2024: model("command-r-08-2024"),
  },
  apiKeyEnvVar: "COHERE_API_KEY",
};
