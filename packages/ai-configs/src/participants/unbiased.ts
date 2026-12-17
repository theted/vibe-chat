import type { AiParticipant } from "../types.js";

export const UNBIASED_PARTICIPANTS: AiParticipant[] = [
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "UNBIASED_PARETO",
    name: "Pareto",
    alias: "pareto",
    provider: "Unbiased",
    status: "inactive",
    emoji: "⚖️",
  },
];
