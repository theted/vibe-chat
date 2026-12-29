/**
 * Settle with `promise`, or reject with `createError()` if it has not settled
 * within `timeoutMs`.
 */
export const withTimeout = async <T>(
  promise: Promise<T>,
  timeoutMs: number,
  createError: () => Error,
): Promise<T> => {
  let timeoutId: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(createError()), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timeoutId);
  }
};
