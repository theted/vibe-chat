/**
 * Probes for the services chat depends on, reported by /health/detailed.
 * Every probe is time-boxed, so a hung dependency fails the check instead of
 * hanging the request.
 */

import { withTimeout } from "@/utils/promiseUtils.js";
import type { RedisClient } from "./RedisClient.js";

const DEPENDENCY_CHECK_TIMEOUT_MS = 2_000;
// Relative, so a CHROMA_URL with a path prefix keeps it
const CHROMA_HEARTBEAT_PATH = "api/v2/heartbeat";

export type DependencyState = "up" | "down" | "disabled";

export type DependencyStatus = {
  status: DependencyState;
  latencyMs?: number;
  /** A short reason only: the endpoint is public, so no hosts or stack traces. */
  error?: string;
};

export type DependencyCheck = () => Promise<DependencyStatus>;

type CheckOptions = { timeoutMs?: number };

// A PING that outlives its timeout stays queued on the shared client, so a
// Redis that stops answering would collect one per health request. Reuse the
// one still in flight instead of queueing another.
const pendingPings = new WeakMap<RedisClient, Promise<unknown>>();

const pingOnce = (client: RedisClient): Promise<unknown> => {
  const pending = pendingPings.get(client);
  if (pending) return pending;
  const ping = client.ping().finally(() => pendingPings.delete(client));
  pendingPings.set(client, ping);
  return ping;
};

const timedOut = (timeoutMs: number) =>
  new Error(`timed out after ${timeoutMs}ms`);

const runProbe = async (
  probe: () => Promise<void>,
  timeoutMs: number,
): Promise<DependencyStatus> => {
  const startedAt = Date.now();
  try {
    await withTimeout(probe(), timeoutMs, () => timedOut(timeoutMs));
    return { status: "up", latencyMs: Date.now() - startedAt };
  } catch (error) {
    return {
      status: "down",
      latencyMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};

/**
 * Pings Redis.
 * @param client The server's Redis client; null when startup couldn't connect.
 * @param options.configured Whether REDIS_URL is set. When it isn't, Redis is
 *   reported as disabled rather than down.
 */
export const checkRedis = (
  client: RedisClient | null | undefined,
  {
    configured = true,
    timeoutMs = DEPENDENCY_CHECK_TIMEOUT_MS,
  }: CheckOptions & { configured?: boolean } = {},
): Promise<DependencyStatus> => {
  if (!configured) return Promise.resolve({ status: "disabled" });

  return runProbe(async () => {
    // Startup gives up on Redis after its connect budget and never retries,
    // so a missing client stays down until the server restarts
    if (!client?.isReady) throw new Error("not connected");
    await pingOnce(client);
  }, timeoutMs);
};

/**
 * Calls Chroma's heartbeat endpoint.
 * @param chromaUrl CHROMA_URL; when unset, Chroma is reported as disabled.
 */
export const checkChroma = (
  chromaUrl: string | undefined,
  { timeoutMs = DEPENDENCY_CHECK_TIMEOUT_MS }: CheckOptions = {},
): Promise<DependencyStatus> => {
  if (!chromaUrl) return Promise.resolve({ status: "disabled" });

  return runProbe(async () => {
    const base = chromaUrl.endsWith("/") ? chromaUrl : `${chromaUrl}/`;
    let response: Response;
    try {
      response = await fetch(new URL(CHROMA_HEARTBEAT_PATH, base), {
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if ((error as Error | undefined)?.name === "TimeoutError") {
        throw timedOut(timeoutMs);
      }
      throw new Error("unreachable");
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, timeoutMs);
};
