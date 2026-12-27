/**
 * Socket.io wire-protocol event names shared between client and server.
 *
 * Single source of truth — a typo on either side of the wire fails silently,
 * so both sides must reference these constants instead of raw strings.
 * Socket.io built-ins ("connect", "disconnect", "connection", ...) are not
 * listed here; neither are client-internal pseudo-events ("connection-status")
 * or orchestrator-internal events ("ais-awakened").
 */
export const SOCKET_EVENTS = {
  // Client → Server
  JOIN_ROOM: "join-room",
  USER_MESSAGE: "user-message",
  GET_AI_PARTICIPANTS: "get-ai-participants",
  GET_METRICS: "get-metrics",
  GET_METRICS_HISTORY: "get-metrics-history",
  JOIN_DASHBOARD: "join-dashboard",
  USER_TYPING_START: "user-typing-start",
  USER_TYPING_STOP: "user-typing-stop",
  // Slash commands: /clear and /debug
  CLEAR_ROOM: "clear-room",
  GET_LAST_PROMPT: "get-last-prompt",

  // Server → Client
  CONNECTION_ESTABLISHED: "connection-established",
  NEW_MESSAGE: "new-message",
  PREVIEW_MESSAGE: "preview-message",
  RECENT_MESSAGES: "recent-messages",
  ROOM_JOINED: "room-joined",
  USER_JOINED: "user-joined",
  USER_LEFT: "user-left",
  AI_PARTICIPANTS: "ai-participants",
  AI_STATUS_CHANGED: "ai-status-changed",
  AI_GENERATING_START: "ai-generating-start",
  AI_GENERATING_STOP: "ai-generating-stop",
  METRICS_UPDATE: "metrics-update",
  METRICS_HISTORY: "metrics-history",
  ROOM_CLEARED: "room-cleared",
  LAST_PROMPT: "last-prompt",
  ERROR: "error",
} as const;

/**
 * `code` of an ERROR event that refuses a join which may well succeed a
 * little later, so a client rejoining after a drop can try again.
 */
export const JOIN_REFUSED_FOR_NOW = "JOIN_REFUSED_FOR_NOW";

/**
 * The server's answer to USER_MESSAGE, through the Socket.IO ack callback:
 * whether the message was posted. A refusal also comes with an ERROR event
 * carrying the reason the user is shown.
 */
export type UserMessageAck = { ok: true } | { ok: false; code?: string };
