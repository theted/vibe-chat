/**
 * useParticipantTyping — matching helpers that resolve whether a given
 * user or AI participant currently has an active typing indicator.
 */

import { useCallback } from "react";
import { normalizeAliasKey } from "@/utils/ai";
import type { NormalizedAiParticipant } from "@/utils/participants";
import type { TypingAI, TypingUser } from "@/types";

export const useParticipantTyping = (
  typingUsers: TypingUser[],
  typingAIs: TypingAI[],
) => {
  const isUserTyping = useCallback(
    (username: string): boolean => {
      const normalizedUsername = username?.toLowerCase();
      return typingUsers.some(
        (user) => !user.isLocal && user.normalized === normalizedUsername,
      );
    },
    [typingUsers],
  );

  const isAITyping = useCallback(
    (aiEntry: NormalizedAiParticipant): boolean => {
      const normalizedTarget = normalizeAliasKey(
        aiEntry.alias || aiEntry.name || aiEntry.displayName,
      );
      return typingAIs.some(
        (ai) =>
          Boolean(ai.id && ai.id === aiEntry.id) ||
          Boolean(normalizedTarget && ai.normalizedAlias === normalizedTarget),
      );
    },
    [typingAIs],
  );

  return { isUserTyping, isAITyping };
};
