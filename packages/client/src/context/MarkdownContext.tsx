/**
 * Where in a message's markdown an element sits, which react-markdown does
 * not tell its renderers: inside a fence (a one-line fence looks like inline
 * code otherwise) or inside a link (an image there must not add a second one).
 */

import { createContext } from "react";
import type { AiParticipant } from "@ai-chat/ai-configs";

export const InFenceContext = createContext(false);
export const InLinkContext = createContext(false);

export interface MentionNames {
  aiParticipants: AiParticipant[];
  participantMentions: string[];
}

/**
 * Whom a code span may mention. Not a prop: that takes a renderer made per
 * list of names, and a new renderer remounts every code block, so someone
 * joining would reset its scroll position and selection.
 */
export const MentionNamesContext = createContext<MentionNames>({
  aiParticipants: [],
  participantMentions: [],
});
