import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const HUGGINGFACE: AIProvider = {
  name: "Hugging Face",
  models: {
    ZEPHYR_141B_A35B: model("huggingface/zephyr-141b-a35b"),
    ZEPHYR_7B_BETA: model("huggingface/zephyr-7b-beta"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
