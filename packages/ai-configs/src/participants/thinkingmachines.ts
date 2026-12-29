import type { AiParticipant } from "../types.js";

export const THINKING_MACHINES_PARTICIPANTS: AiParticipant[] = [
  // Parked 2026-12-29: OpenRouter no longer serves it (requests 404)
  {
    id: "THINKING_MACHINES_INKLING_SMALL",
    name: "Inkling Small",
    alias: "inkling-small",
    provider: "Thinking Machines",
    status: "inactive",
    emoji: "🆕",
  },
  {
    id: "THINKING_MACHINES_INKLING_2_SMALL",
    name: "Inkling 2 Small",
    alias: "inkling-2-small",
    provider: "Thinking Machines",
    status: "active",
    emoji: "📝",
  },
  {
    id: "THINKING_MACHINES_INKLING_2_MINI",
    name: "Inkling 2 Mini",
    alias: "inkling-2-mini",
    provider: "Thinking Machines",
    status: "active",
    emoji: "✏️",
  },
  {
    id: "THINKING_MACHINES_INKLING",
    name: "Inkling",
    alias: "inkling",
    provider: "Thinking Machines",
    status: "active",
    emoji: "💭",
  },
];
