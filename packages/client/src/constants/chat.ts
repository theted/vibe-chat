/**
 * Client runtime constants: server address, timeouts, limits and flags.
 */
import { parseBooleanFlag } from "@ai-chat/ai-configs";

const resolveServerUrl = (): string => {
  const envUrl = (import.meta.env.VITE_SERVER_URL || "").trim();
  if (envUrl) {
    return envUrl;
  }

  if (typeof window !== "undefined" && window.location) {
    const { protocol, hostname, port } = window.location;
    if (port === "3000") {
      const targetPort = import.meta.env.VITE_SERVER_PORT || "3001";
      return `${protocol}//${hostname}:${targetPort}`;
    }
    const portSegment = port ? `:${port}` : "";
    return `${protocol}//${hostname}${portSegment}`;
  }

  return "http://localhost:3001";
};

export const SERVER_URL = resolveServerUrl();
/**
 * How long the "checking your session" overlay may cover the app while the
 * auto-join round trip is in flight. Past this the guest view is shown, so an
 * unreachable server degrades to a usable page instead of a blank one.
 */
export const AUTH_LOADING_TIMEOUT_MS = 5_000;
// How long a server error stays above the composer (its toast goes sooner)
export const ERROR_BANNER_DURATION_MS = 8_000;

export const ROOM_SWITCH_OFFLINE_NOTICE =
  "Reconnecting. Pick a room again in a moment.";

// Waits before asking again when a rejoin is refused for now. A dropped
// connection keeps its seat until the server notices, about 45 seconds.
export const REJOIN_RETRY_DELAYS_MS = [15_000, 35_000];
// How long a sent message may wait for the server's ack before it counts as
// lost; the server answers as soon as it has posted it
export const MESSAGE_ACK_TIMEOUT_MS = 10_000;
// After a lost ack on a live connection (a slow server), how much longer the
// message may take to show up in the room before it counts as not sent
export const UNCONFIRMED_MESSAGE_GRACE_MS = 20_000;

export const PRIVATE_CONVERSATIONS_ENABLED = parseBooleanFlag(
  import.meta.env.VITE_PRIVATE_CONVERSATIONS_ENABLED,
  true,
);

// Warn the room once the AIs have this few messages left before they rest
export const AI_BUDGET_WARNING_AT = 3;

/** Messages kept in memory per room; older ones drop off the top. */
export const MAX_LOADED_MESSAGES = 80;

/** Answers taller than this fold, so a fold never hides just a few lines. */
export const COLLAPSE_ABOVE_PX = 560;
