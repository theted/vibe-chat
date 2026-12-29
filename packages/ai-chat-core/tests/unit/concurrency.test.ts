import { describe, expect, it } from "bun:test";
import { runWithConcurrencyLimit } from "@/utils/concurrency.js";

describe("runWithConcurrencyLimit", () => {
  it.each([
    [3, 3],
    [0, 1],
    [50, 10],
  ])("with a limit of %p runs %p tasks at once", async (limit, expected) => {
    let running = 0;
    let peak = 0;
    const done: number[] = [];
    const tasks = Array.from({ length: 10 }, (_, index) => async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running -= 1;
      done.push(index);
    });

    await runWithConcurrencyLimit(tasks, limit);

    expect(peak).toBe(expected);
    expect(done.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("rejects when a task fails, while the other workers finish the rest", async () => {
    const done: string[] = [];
    const run = runWithConcurrencyLimit(
      [
        async () => {
          throw new Error("boom");
        },
        async () => void done.push("second"),
        async () => void done.push("third"),
      ],
      2,
    );

    await expect(run).rejects.toThrow("boom");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(done).toEqual(["second", "third"]);
  });

  it("does nothing without tasks", async () => {
    await expect(runWithConcurrencyLimit([], 4)).resolves.toBeUndefined();
  });
});
