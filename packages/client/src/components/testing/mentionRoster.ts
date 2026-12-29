/**
 * A tiny roster standing in for "@/config/aiParticipants", so mention tests
 * don't depend on which models are active today:
 * vi.mock("@/config/aiParticipants", () => import("./testing/mentionRoster"))
 */

import type { AiParticipant } from "@ai-chat/ai-configs";

const toParticipant = (
  name: string,
  emoji: string,
  status: AiParticipant["status"] = "active",
): AiParticipant => ({
  id: name.toUpperCase(),
  name,
  alias: name.toLowerCase(),
  provider: "Test",
  status,
  emoji,
});

export const DEFAULT_AI_PARTICIPANTS = [
  toParticipant("Alpha", "🅰️"),
  toParticipant("Beta", "🅱️"),
  toParticipant("Gamma", "🌀"),
  // Parked: must never be offered as a mention target
  toParticipant("Delta", "🔻", "inactive"),
];

export const getActiveParticipants = () =>
  DEFAULT_AI_PARTICIPANTS.filter((ai) => ai.status === "active");
