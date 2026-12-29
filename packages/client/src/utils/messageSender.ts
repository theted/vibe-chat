/**
 * Message sender resolution - matches a chat message to a known AI and
 * derives its label, emoji and voice key. Pure so the transcript, the room
 * aura and reply quotes all resolve a sender the same way.
 */

import { normalizeAliasKey, resolveEmoji } from "@/utils/ai";
import { getModelVoiceKey } from "@/utils/voice";
import type { Message } from "@/types";
import type { AiParticipant } from "@/config/aiParticipants";

const DEFAULT_AI_DISPLAY_NAME = "AI Assistant";

export const findMatchedAI = (
  message: Message,
  aiParticipants: AiParticipant[],
): AiParticipant | null => {
  if (message.senderType !== "ai") return null;

  const targets = new Set(
    [
      message.aiId,
      message.aiName,
      message.alias,
      message.displayName,
      message.modelName,
      message.modelKey,
      message.modelId,
      message.sender,
    ]
      .map(normalizeAliasKey)
      .filter(Boolean),
  );

  return (
    aiParticipants.find(({ id, alias, name }) =>
      [id, alias, name].some((value) => targets.has(normalizeAliasKey(value))),
    ) ?? null
  );
};

export const getAIEmoji = (
  message: Message,
  matchedAI: AiParticipant | null,
): string => {
  if (message.senderType !== "ai") return "";
  if (message.emoji) return message.emoji;
  if (message.aiEmoji) return message.aiEmoji;
  if (matchedAI?.emoji) return matchedAI.emoji;

  if (message.providerKey || message.modelKey) {
    const combined = `${normalizeAliasKey(message.providerKey)}${normalizeAliasKey(message.modelKey)}`;
    const resolved = resolveEmoji(combined);
    if (resolved) return resolved;
  }

  return resolveEmoji(message.aiId || message.sender);
};

export const getAIDisplayName = (
  message: Message,
  matchedAI: AiParticipant | null,
): string => {
  if (message.senderType !== "ai") return message.sender;

  const formatModelReference = (value: string | undefined): string =>
    value ? value.replace(/_/g, " ").trim() : "";

  const candidates = [
    matchedAI?.name,
    message.displayName,
    message.modelName,
    formatModelReference(message.modelKey),
    formatModelReference(message.modelId),
    message.alias,
    message.aiName,
    message.sender,
  ];

  return (
    candidates.find((v) => v && v.trim().length > 0) || DEFAULT_AI_DISPLAY_NAME
  );
};

/**
 * Each model speaks in its own voice (see getModelVoiceKey); a model missing
 * from the roster falls back to its id or name, so it still keeps one colour.
 */
export const getVoiceKey = (
  message: Message,
  matchedAI: AiParticipant | null,
  senderName = getAIDisplayName(message, matchedAI),
): string =>
  matchedAI
    ? getModelVoiceKey(matchedAI)
    : normalizeAliasKey(message.aiId || message.alias || senderName);

/** Voice key for a message, or null for humans and system lines. */
export const getMessageVoiceKey = (
  message: Message,
  aiParticipants: AiParticipant[],
): string | null =>
  message.senderType === "ai"
    ? getVoiceKey(message, findMatchedAI(message, aiParticipants))
    : null;
