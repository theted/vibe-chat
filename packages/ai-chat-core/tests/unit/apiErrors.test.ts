import { describe, expect, it } from "bun:test";
import {
  describeAPIError,
  toServiceAPIError,
} from "@/services/base/apiErrors.js";
import { ServiceAPIError, ServiceTimeoutError } from "@/types/services.js";

/** The shape the OpenAI SDK throws: a message plus the parsed body. */
const sdkError = (status: number, body: unknown, message = `${status}`) =>
  Object.assign(new Error(message), { status, error: body });

describe("describeAPIError", () => {
  it.each([
    [
      "an OpenAI-style body",
      sdkError(404, { message: "The model `gpt-9` does not exist" }),
      "The model `gpt-9` does not exist",
    ],
    [
      "a raw body with an error string",
      { status: 402, body: { error: "Insufficient credits" } },
      "Insufficient credits",
    ],
    [
      "an axios-style response",
      { response: { data: { message: "Bad key" } } },
      "Bad key",
    ],
    ["a plain Error", new Error("socket hang up"), "socket hang up"],
    ["a status with nothing else", { status: 503 }, "HTTP 503"],
    ["a string", "boom", "boom"],
    ["nothing", undefined, "Unknown error"],
  ])("reads %s", (_label, error, expected) => {
    expect(describeAPIError(error)).toBe(expected);
  });

  it("looks inside a ServiceAPIError for the provider's words", () => {
    const wrapped = new ServiceAPIError(
      "API request failed with status 402",
      "Mistral",
      402,
      sdkError(402, { message: "You need a subscription" }),
    );
    expect(describeAPIError(wrapped)).toBe(
      "API request failed with status 402: You need a subscription",
    );
  });

  it("adds nothing when the kept response explains nothing", () => {
    const malformed = new ServiceAPIError(
      "Invalid API response: no choices",
      "Grok",
      undefined,
      { choices: [] },
    );
    expect(describeAPIError(malformed)).toBe(
      "Invalid API response: no choices",
    );
  });
});

describe("toServiceAPIError", () => {
  it("keeps the status and the provider's explanation", () => {
    const original = sdkError(401, { message: "Incorrect API key" });
    const error = toServiceAPIError(original, "Grok") as ServiceAPIError;

    expect(error).toBeInstanceOf(ServiceAPIError);
    expect(error.message).toBe(
      "API request failed with status 401: Incorrect API key",
    );
    expect(error.statusCode).toBe(401);
    expect(error.service).toBe("Grok");
    expect(error.apiError).toBe(original);
  });

  it("passes timeouts and already-wrapped errors through", () => {
    const timeout = new ServiceTimeoutError("too slow", "Grok", 10);
    const wrapped = new ServiceAPIError("nope", "Grok");

    expect(toServiceAPIError(timeout, "Grok")).toBe(timeout);
    expect(toServiceAPIError(wrapped, "Grok")).toBe(wrapped);
  });

  it("wraps a failure without a status", () => {
    expect(toServiceAPIError(new Error("ECONNRESET"), "Grok").message).toBe(
      "API request failed: ECONNRESET",
    );
  });
});
