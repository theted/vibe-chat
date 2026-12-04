import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { getProviderAIConfigs } from "@/config/aiModels.js";
import { collectConfiguredAIs } from "./aiOrchestrator.js";

const ENV_KEYS = ["OPENAI_API_KEY", "OPENAI_MODEL_ALLOWLIST"] as const;
let saved: Partial<Record<(typeof ENV_KEYS)[number], string>>;

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("collectConfiguredAIs", () => {
  // Participant status is the one switch (OPENAI_MODEL_ALLOWLIST removed
  // 2026-12-03), so a leftover value in someone's .env changes nothing
  it("loads every enabled OpenAI model, whatever OPENAI_MODEL_ALLOWLIST says", () => {
    const enabled = getProviderAIConfigs("OPENAI");
    process.env.OPENAI_API_KEY = "test-key";
    process.env.OPENAI_MODEL_ALLOWLIST = enabled[0]?.modelKey;

    const openAI = collectConfiguredAIs().filter(
      ({ providerKey }) => providerKey === "OPENAI",
    );

    expect(enabled.length).toBeGreaterThan(1);
    expect(openAI).toEqual(enabled);
  });
});
