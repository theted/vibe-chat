import { describe, expect, it } from "bun:test";

import { createRecentMessageIds } from "./recentMessageIds.js";

describe("createRecentMessageIds", () => {
  it("lets an id through once per user within the TTL", () => {
    let time = 0;
    const ids = createRecentMessageIds({ ttlMs: 1_000, now: () => time });

    expect(ids.claim("ada", "m1")).toBe(true);
    expect(ids.claim("ada", "m1")).toBe(false);
    // Usernames are not authenticated: one user's id never blocks another's
    expect(ids.claim("bob", "m1")).toBe(true);

    time = 1_001;
    expect(ids.claim("ada", "m1")).toBe(true);
  });

  it("forgets a released claim", () => {
    const ids = createRecentMessageIds();

    ids.claim("ada", "m1");
    ids.release("ada", "m1");

    expect(ids.claim("ada", "m1")).toBe(true);
  });

  it("drops the oldest ids past its size limit", () => {
    const ids = createRecentMessageIds({ maxEntries: 2 });

    ids.claim("ada", "m1");
    ids.claim("ada", "m2");
    ids.claim("ada", "m3");

    expect(ids.claim("ada", "m3")).toBe(false);
    expect(ids.claim("ada", "m1")).toBe(true);
  });

  it("still refuses a live id when full", () => {
    const ids = createRecentMessageIds({ maxEntries: 2 });

    ids.claim("ada", "m1");
    ids.claim("ada", "m2");

    expect(ids.claim("ada", "m1")).toBe(false);
  });
});
