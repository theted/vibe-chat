import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultClientBuildDir = path.resolve(__dirname, "../../../client/dist");

export const allowedOrigins = "*";
export const port = Number(process.env.PORT || 3001);
export const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";
export const clientBuildDir = process.env.CLIENT_BUILD_DIR
  ? path.resolve(process.env.CLIENT_BUILD_DIR)
  : defaultClientBuildDir;

/**
 * Epoch ms of the last EC2 deploy, or null. Set by deploy-ec2.yml on every
 * `up`; unset in local runs, so the dashboard shows "Unknown" there.
 */
export const parseDeployedAt = (raw: string | undefined): number | null => {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? null : parsed;
};

export const deployedAtMs = parseDeployedAt(process.env.DEPLOYED_AT);

// Human message rate limits, per client IP. Both apply at once: the hourly
// window caps bursts, the daily one caps steady use. Every human message can
// set off up to DEFAULTS.MAX_AI_MESSAGES AI replies, so these bound API spend.
const HOUR_MS = 60 * 60 * 1000;
export const USER_MESSAGE_LIMITS = [
  { windowMs: HOUR_MS, maxMessages: 10 },
  { windowMs: 24 * HOUR_MS, maxMessages: 50 },
] as const;

// TEMP: usernames (case-insensitive) that skip USER_MESSAGE_LIMITS. Names
// aren't authenticated, so anyone who joins as one of these skips the limit
// too - acceptable until there's real auth. Override with a comma-separated
// RATE_LIMIT_EXEMPT_USERNAMES (empty string = nobody exempt).
export const RATE_LIMIT_EXEMPT_USERNAMES: ReadonlySet<string> = new Set(
  (process.env.RATE_LIMIT_EXEMPT_USERNAMES ?? "theted")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean),
);

// /clear wipes a room for everyone and nobody has to log in, so one clear
// per room per window keeps a visitor from blanking the room on a loop
export const CLEAR_ROOM_COOLDOWN_MS = 30 * 1000;

// Broker priorities: people are delivered before @Chat, @Chat before AIs
export const USER_MESSAGE_PRIORITY = 1000;
export const CHAT_ASSISTANT_MESSAGE_PRIORITY = 800;
export const MAX_ROOM_PARTICIPANTS = 50;
// Of those, the most one network address may hold, so a room's seats are
// shared between networks
export const MAX_ROOM_SEATS_PER_ADDRESS = 25;

// Events one socket may send per window. A person typing and switching rooms
// stays far below this.
export const SOCKET_EVENT_WINDOW_MS = 10 * 1000;
export const SOCKET_EVENT_LIMIT = 60;

// Validation limits
export const USERNAME_MAX_LENGTH = 50;
// Room for a private group id: the owner's name plus MAX_PRIVATE_ROOM_AIS ids
export const ROOM_ID_MAX_LENGTH = 2048;

// Socket.IO rooms that are not chat rooms. Joining one as a chat room would
// subscribe the socket to another audience's events.
export const DASHBOARD_ROOM_ID = "dashboard";
export const PREVIEW_ROOM_ID = "preview-default-room";
export const RESERVED_ROOM_IDS: ReadonlySet<string> = new Set([
  DASHBOARD_ROOM_ID,
  PREVIEW_ROOM_ID,
]);

// @Chat assistant: each answer is a multi-round agent run (and a web search
// alone pulls ~20k tokens), and the AIs are prompted to ask @Chat, so their
// questions are throttled per room. Human questions are not.
export const CHAT_ASSISTANT_AI_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes
// Messages handed to @Chat for quoting in a GitHub issue it files
export const CHAT_ASSISTANT_ISSUE_CONTEXT_MESSAGES = 12;
// One answer per room at a time; a person asking meanwhile hears why it's
// ignored (AI askers are skipped silently, like the cooldown)
export const CHAT_ASSISTANT_BUSY_NOTICE =
  "I'm still answering another question here. Ask me again in a moment.";
