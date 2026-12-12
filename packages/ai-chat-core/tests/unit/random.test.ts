import { describe, expect, it } from "bun:test";
import { pickWeighted, sampleWeighted } from "@/utils/orchestrator/random.js";

const options = [
  { name: "a", weight: 0.6 },
  { name: "b", weight: 0.6 },
  { name: "c", weight: 0.3 },
];
const weightOf = ({ weight }: { weight: number }) => weight;

describe("pickWeighted", () => {
  it.each([
    [0, "a"],
    [0.39, "a"],
    [0.41, "b"],
    [0.79, "b"],
    [0.81, "c"],
    [0.999, "c"],
  ])("scales a roll of %p to the total weight", (roll, expected) => {
    // Total weight is 1.5: a plain [0, 1) roll would stop at "b" by 0.8
    expect(pickWeighted(options, weightOf, () => roll)?.name).toBe(expected);
  });

  it("never picks an item without weight", () => {
    const picks = [0, 0.5, 0.999].map(
      (roll) =>
        pickWeighted(
          [
            { name: "off", weight: 0 },
            { name: "on", weight: 1 },
            { name: "negative", weight: -3 },
          ],
          weightOf,
          () => roll,
        )?.name,
    );
    expect(picks).toEqual(["on", "on", "on"]);
  });

  it("returns undefined when nothing can be picked", () => {
    expect(pickWeighted([], weightOf)).toBeUndefined();
    expect(
      pickWeighted([{ name: "off", weight: 0 }], weightOf),
    ).toBeUndefined();
  });
});

describe("sampleWeighted", () => {
  it("picks distinct items, and no more than there are", () => {
    const names = sampleWeighted(options, 5, weightOf).map(({ name }) => name);
    expect(names.sort()).toEqual(["a", "b", "c"]);
  });

  it("fills up with zero-weight items once the weighted ones are taken", () => {
    const pool = [
      { name: "silent", weight: 0 },
      { name: "loud", weight: 2 },
    ];
    expect(sampleWeighted(pool, 2, weightOf).map(({ name }) => name)).toEqual([
      "loud",
      "silent",
    ]);
  });
});
