import { describe, expect, it } from "bun:test";

import type { ProviderErrorKind } from "@/types.js";
import { classifyProviderError, toPublicErrorLog } from "./publicErrorLogs.js";

describe("classifyProviderError", () => {
  it.each<[string, ProviderErrorKind]>([
    ["Request timed out after 150000ms", "timeout"],
    ["This operation was aborted", "timeout"],
    ["402 Payment Required: insufficient credits", "billing"],
    ["429 You exceeded your current quota", "rate-limit"],
    ["Rate limit reached for gpt-4o", "rate-limit"],
    ["401 Incorrect API key provided: sk-abc***", "auth"],
    ["403 Forbidden", "auth"],
    ["404 model_not_found: the model does not exist", "unavailable"],
    ["529 Overloaded", "provider"],
    ["503 Service Unavailable", "provider"],
    [
      "Failed to parse Anthropic response: unexpected response structure",
      "bad-response",
    ],
    ["Something odd happened", "other"],
  ])("files %p as %p", (message, kind) => {
    expect(classifyProviderError(message)).toBe(kind);
  });
});

describe("toPublicErrorLog", () => {
  it("drops the raw message and keeps provider, model and time", () => {
    const entry = toPublicErrorLog({
      provider: "openai",
      model: "gpt-4o",
      message: "401 Incorrect API key provided: sk-proj-abc123",
      timestamp: 1,
    });

    expect(entry).toEqual({
      provider: "openai",
      model: "gpt-4o",
      kind: "auth",
      timestamp: 1,
    });
    expect(JSON.stringify(entry)).not.toContain("sk-proj");
  });
});
