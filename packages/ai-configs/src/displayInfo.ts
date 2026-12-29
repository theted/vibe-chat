import { DEFAULT_AI_PARTICIPANTS } from "./participants.js";
import type { AiDisplayInfoMap } from "./types.js";

/**
 * Display metadata for AI providers/models.
 * Shared across packages to ensure consistent labels and emoji.
 * New models are automatically included via DEFAULT_AI_PARTICIPANTS.
 */
export const AI_DISPLAY_INFO: AiDisplayInfoMap = Object.fromEntries(
  DEFAULT_AI_PARTICIPANTS.map(({ id, name, alias, emoji, traits }) => [
    id,
    { displayName: name, alias, emoji, ...(traits ? { traits } : {}) },
  ]),
);
