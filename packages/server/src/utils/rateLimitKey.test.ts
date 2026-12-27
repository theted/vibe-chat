import { describe, expect, it } from "bun:test";

import { toRateLimitKey } from "./rateLimitKey.js";

describe("toRateLimitKey", () => {
  it("counts every address of an IPv6 /64 as one client", () => {
    const keys = [
      "2001:db8:aa:1::1",
      "2001:0db8:00aa:0001:dead:beef:0:2",
      "2001:DB8:AA:1:ffff:ffff:ffff:ffff",
    ].map(toRateLimitKey);
    expect(new Set(keys)).toEqual(new Set(["2001:db8:aa:1::/64"]));
  });

  it("keeps different /64 networks apart", () => {
    expect(toRateLimitKey("2001:db8:aa:1::1")).not.toBe(
      toRateLimitKey("2001:db8:aa:2::1"),
    );
  });

  it("leaves IPv4 alone, mapped or not", () => {
    expect(toRateLimitKey("203.0.113.7")).toBe("203.0.113.7");
    expect(toRateLimitKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("passes on a missing address", () => {
    expect(toRateLimitKey(null)).toBeNull();
  });
});
