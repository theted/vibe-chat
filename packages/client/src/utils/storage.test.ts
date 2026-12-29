import { afterEach, describe, expect, it, vi } from "vitest";
import { getStorageItem, removeStorageItem, setStorageItem } from "./storage";

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("storage helpers", () => {
  it("round-trips string values", () => {
    expect(setStorageItem("key", "value")).toBe(true);
    expect(getStorageItem("key")).toBe("value");
    expect(removeStorageItem("key")).toBe(true);
    expect(getStorageItem("key")).toBeNull();
  });

  it("warns and returns safe defaults when localStorage throws", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    expect(setStorageItem("key", "value")).toBe(false);
    expect(warn).toHaveBeenCalled();
  });
});
