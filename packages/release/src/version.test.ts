import { describe, expect, it } from "bun:test";
import { findReleaseTag, nextVersion } from "./version.js";

describe("nextVersion", () => {
  it("bumps the minor number for a feature, else the patch number", () => {
    expect(nextVersion("v1.4.2", { mode: "auto", hasFeature: true })).toBe(
      "v1.5.0",
    );
    expect(nextVersion("v1.4.9", { mode: "auto", hasFeature: false })).toBe(
      "v1.4.10",
    );
  });

  it("bumps the major number only when asked to", () => {
    expect(nextVersion("v1.4.2", { mode: "major", hasFeature: false })).toBe(
      "v2.0.0",
    );
  });

  it("rejects a tag that is not a version", () => {
    expect(() =>
      nextVersion("latest", { mode: "auto", hasFeature: false }),
    ).toThrow("not a release version");
  });
});

describe("findReleaseTag", () => {
  it("skips tags that are not releases", () => {
    expect(findReleaseTag(["v2.0.0-rc.1", "vnext", "v1.10.0", "v1.9.0"])).toBe(
      "v1.10.0",
    );
    expect(findReleaseTag([""])).toBeUndefined();
  });
});
