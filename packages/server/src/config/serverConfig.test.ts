import { describe, expect, it } from "bun:test";
import { parseDeployedAt } from "./serverConfig.js";

describe("parseDeployedAt", () => {
  it("returns null when DEPLOYED_AT is unset or empty (local runs)", () => {
    expect(parseDeployedAt(undefined)).toBeNull();
    expect(parseDeployedAt("")).toBeNull();
  });

  it("returns epoch ms for an ISO-8601 UTC stamp", () => {
    expect(parseDeployedAt("2026-12-19T10:15:00Z")).toBe(
      Date.UTC(2026, 11, 19, 10, 15, 0),
    );
  });

  it("returns null for a value that is not a date, so the dashboard shows Unknown", () => {
    expect(parseDeployedAt("not-a-date")).toBeNull();
  });
});
