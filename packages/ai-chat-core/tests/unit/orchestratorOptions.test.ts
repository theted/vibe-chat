import { describe, expect, it } from "bun:test";
import { DEFAULTS } from "@/orchestrator/constants.js";
import { resolveOrchestratorOptions } from "@/orchestrator/orchestratorOptions.js";

describe("resolveOrchestratorOptions", () => {
  it("fills in every default", () => {
    expect(resolveOrchestratorOptions()).toEqual({
      maxMessages: DEFAULTS.MAX_MESSAGES,
      maxAIMessages: DEFAULTS.MAX_AI_MESSAGES,
      maxConcurrentResponses: DEFAULTS.MAX_CONCURRENT_RESPONSES,
      delays: {
        minUserResponseDelay: DEFAULTS.MIN_USER_RESPONSE_DELAY,
        maxUserResponseDelay: DEFAULTS.MAX_USER_RESPONSE_DELAY,
        minBackgroundDelay: DEFAULTS.MIN_BACKGROUND_DELAY,
        maxBackgroundDelay: DEFAULTS.MAX_BACKGROUND_DELAY,
        minDelayBetweenAI: DEFAULTS.MIN_DELAY_BETWEEN_AI,
        maxDelayBetweenAI: DEFAULTS.MAX_DELAY_BETWEEN_AI,
      },
    });
  });

  it("keeps a delay of 0 instead of swapping in the default", () => {
    const { delays } = resolveOrchestratorOptions({
      minUserResponseDelay: 0,
      maxUserResponseDelay: 0,
      minDelayBetweenAI: 0,
    });

    expect(delays).toMatchObject({
      minUserResponseDelay: 0,
      maxUserResponseDelay: 0,
      minDelayBetweenAI: 0,
      maxDelayBetweenAI: DEFAULTS.MAX_DELAY_BETWEEN_AI,
    });
  });

  it.each([
    ["maxAIMessages", 0],
    ["maxMessages", -1],
    ["maxConcurrentResponses", 1.5],
    ["maxConcurrentResponses", Number.NaN],
  ])("rejects %s = %p by name", (name, value) => {
    expect(() => resolveOrchestratorOptions({ [name]: value })).toThrow(name);
  });

  it("rejects a negative delay by name", () => {
    expect(() =>
      resolveOrchestratorOptions({ minBackgroundDelay: -1 }),
    ).toThrow("minBackgroundDelay");
  });
});
