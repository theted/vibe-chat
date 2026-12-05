import { describe, expect, it } from "vitest";
import { getConnectionPhase } from "./connection";

describe("getConnectionPhase", () => {
  it("is connecting before the first connect", () => {
    expect(getConnectionPhase({ connected: false })).toBe("connecting");
  });

  it("is reconnecting once a connection has dropped", () => {
    expect(
      getConnectionPhase({ connected: false, reason: "transport close" }),
    ).toBe("reconnecting");
  });

  it("is connected while connected", () => {
    expect(getConnectionPhase({ connected: true, socketId: "abc" })).toBe(
      "connected",
    );
  });
});
