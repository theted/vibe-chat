import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via Llama API (OpenAI-compatible endpoint).

export const LLAMA: AIProvider = {
  name: "Meta",
  models: {
    LLAMA_3_3_70B_INSTRUCT: model("meta-llama/llama-3.3-70b-instruct"),
    LLAMA_3_3_70B_INSTRUCT_FREE: model(
      "meta-llama/llama-3.3-70b-instruct:free",
    ),
    LLAMA_4_MAVERICK: model("meta-llama/llama-4-maverick"),
    LLAMA_4_SCOUT: model("meta-llama/llama-4-scout"),
  },
  apiKeyEnvVar: "LLAMA_API_KEY",
};
