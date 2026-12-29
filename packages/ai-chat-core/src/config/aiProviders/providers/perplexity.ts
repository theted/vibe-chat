import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

export const PERPLEXITY: AIProvider = {
  name: "Perplexity",
  // Served through OpenRouter since 2026-10-13: the direct PERPLEXITY_API_KEY fails because
  // the account is out of credits (401 "You exceeded your current quota").
  // To go back, restore the direct ids and env var from git history.
  models: {
    SONAR_PRO_SEARCH: model("perplexity/sonar-pro-search"),
    // Search models
    SONAR: model("perplexity/sonar"),
    SONAR_PRO: model("perplexity/sonar-pro"),
    // Reasoning models
    SONAR_REASONING_PRO: model("perplexity/sonar-reasoning-pro"),
    // Research models
    SONAR_DEEP_RESEARCH: model("perplexity/sonar-deep-research"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
