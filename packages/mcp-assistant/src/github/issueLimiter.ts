/**
 * In-memory sliding-window cap on issues filed (and, with its own limits,
 * comments posted). Process-local: a restart forgets recent actions, which
 * at worst allows one extra burst - accepted over adding Redis to this package.
 */

type IssueLimit = { windowMs: number; maxCount: number };

/** A full window, and how long until it has room again. */
export type IssueLimitBlock = { retryAfterMs: number; limit: IssueLimit };

/** Pure check: the full window with the longest wait, or null if none is full. */
export const checkIssueLimits = (
  filedAt: number[],
  now: number,
  limits: readonly IssueLimit[],
): IssueLimitBlock | null => {
  for (const limit of [...limits].sort((a, b) => b.windowMs - a.windowMs)) {
    const inWindow = filedAt.filter((time) => now - time < limit.windowMs);
    if (inWindow.length >= limit.maxCount) {
      const oldest = Math.min(...inWindow);
      return { retryAfterMs: oldest + limit.windowMs - now, limit };
    }
  }
  return null;
};

export class IssueLimiter {
  private filedAt: number[] = [];

  constructor(private readonly limits: readonly IssueLimit[]) {}

  /** The blocking window, or null when there is room for another. */
  check(now = Date.now()): IssueLimitBlock | null {
    return checkIssueLimits(this.filedAt, now, this.limits);
  }

  record(now = Date.now()): void {
    const longest = Math.max(...this.limits.map(({ windowMs }) => windowMs));
    this.filedAt = [
      ...this.filedAt.filter((time) => now - time < longest),
      now,
    ];
  }

  /**
   * Takes a slot before the request goes out, so another question can't pass
   * check() while it is in flight. Returns how to give it back if nothing got
   * posted.
   */
  reserve(now = Date.now()): () => void {
    this.record(now);
    return () => {
      const index = this.filedAt.lastIndexOf(now);
      this.filedAt = this.filedAt.filter((_, position) => position !== index);
    };
  }
}
