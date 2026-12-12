export const STORAGE_KEYS = {
  THEME: "ai-chat-theme",
  USERNAME: "ai-chat-username",
  // Set once the first-use @Chat tip is dismissed, so it never comes back
  CHAT_TIP_SEEN: "ai-chat-seen-chat-tip",
} as const;

/**
 * Where the transcript used to be cached, one key for every room, so a
 * private chat could linger there. Every connect overwrote it with server
 * history anyway; the cache was dropped on 2026-12-03 and the app deletes
 * what an older version left behind.
 */
export const LEGACY_TRANSCRIPT_KEY = "ai-chat-messages";
