import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useStableArray } from "./useStableArray";

describe("useStableArray", () => {
  it("keeps the first array while the items stay the same", () => {
    const first = ["ada", "bo"];
    const { result, rerender } = renderHook(
      ({ items }) => useStableArray(items),
      {
        initialProps: { items: first },
      },
    );

    rerender({ items: ["ada", "bo"] });

    expect(result.current).toBe(first);
  });

  it("switches to the new array when an item changes", () => {
    const { result, rerender } = renderHook(
      ({ items }) => useStableArray(items),
      {
        initialProps: { items: ["ada"] },
      },
    );
    const next = ["ada", "cy"];

    rerender({ items: next });

    expect(result.current).toBe(next);
  });
});
