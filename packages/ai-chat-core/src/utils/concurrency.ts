/**
 * Run async tasks with a concurrency limit. Workers share one iterator, so
 * each task is taken by whichever worker is free first.
 */
export const runWithConcurrencyLimit = async (
  tasks: Array<() => Promise<void>>,
  limit: number,
): Promise<void> => {
  const queue = tasks.values();
  const workerCount = Math.min(Math.max(1, limit), tasks.length);
  const workers = Array.from({ length: workerCount }, async () => {
    for (const task of queue) await task();
  });

  await Promise.all(workers);
};
