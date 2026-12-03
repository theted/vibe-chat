import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const PERPLEXITY: AIProvider = {
  name: "Perplexity",
  // Served through OpenRouter since 2026-10-13: the direct PERPLEXITY_API_KEY fails because
  // the account is out of credits (401 "You exceeded your current quota").
  // To go back, restore the direct ids and env var from git history.
  models: {
    // Search models
    SONAR: {
      id: "perplexity/sonar",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    SONAR_PRO: {
      id: "perplexity/sonar-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Reasoning models
    SONAR_REASONING_PRO: {
      id: "perplexity/sonar-reasoning-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Research models
    SONAR_DEEP_RESEARCH: {
      id: "perplexity/sonar-deep-research",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
