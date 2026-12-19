/**
 * Client message ids seen lately, per user, so a message sent again after
 * its ack was lost is not posted twice. The client reuses the id when the
 * user resends a handed-back message, and a repeat inside the TTL is
 * answered as delivered without posting. Kept in memory: a server restart
 * forgets them, which only matters for a resend across the restart.
 */

const RECENT_MESSAGE_ID_TTL_MS = 5 * 60 * 1000;
// Bounds memory if a client sends ids in a flood; the oldest go first
const MAX_RECENT_MESSAGE_IDS = 10_000;

export type RecentMessageIds = {
  /** Claim an id for a user: false when it was claimed within the TTL. */
  claim: (username: string, messageId: string) => boolean;
  /** Give a claim back, for a message that was not posted after all. */
  release: (username: string, messageId: string) => void;
};

export const createRecentMessageIds = ({
  ttlMs = RECENT_MESSAGE_ID_TTL_MS,
  maxEntries = MAX_RECENT_MESSAGE_IDS,
  now = Date.now,
}: {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
} = {}): RecentMessageIds => {
  // key -> expiry. Every claim gets the same TTL, so insertion order is
  // expiry order and a sweep can stop at the first live entry.
  const expiries = new Map<string, number>();
  const keyFor = (username: string, messageId: string) =>
    `${username}\n${messageId}`;

  const sweep = (time: number) => {
    for (const [key, expiry] of expiries) {
      if (expiry > time && expiries.size < maxEntries) return;
      expiries.delete(key);
    }
  };

  const claim = (username: string, messageId: string) => {
    const time = now();
    const key = keyFor(username, messageId);
    // Checked before the sweep, which evicts the oldest live ids when full:
    // a retry of one of them must still count as a repeat
    if ((expiries.get(key) ?? 0) > time) return false;
    sweep(time);
    expiries.set(key, time + ttlMs);
    return true;
  };

  const release = (username: string, messageId: string) => {
    expiries.delete(keyFor(username, messageId));
  };

  return { claim, release };
};
