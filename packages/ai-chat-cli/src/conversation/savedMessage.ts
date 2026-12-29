/** One message as found in a conversation file, from any version of the CLI. */

import { USER_NAME } from "@/config/constants.js";

/** Speaker of a saved reply that doesn't say whose it was. */
const UNNAMED_SPEAKER = "Assistant";

/**
 * Files from 2025 have `from` and an ISO `timestamp` but no `role`; some from
 * 2026 have nothing but `role`. Now all three are saved, with the time in
 * milliseconds.
 */
export interface SavedMessage {
  role?: string;
  from?: string;
  content: string;
  timestamp?: string | number;
}

/** Who said it: "User", a model's name, or "Assistant" when it isn't known. */
export const getSpeakerName = ({ role, from }: SavedMessage): string =>
  role?.toLowerCase() === "user" ? USER_NAME : from || UNNAMED_SPEAKER;
