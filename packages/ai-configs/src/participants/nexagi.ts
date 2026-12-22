import type { AiParticipant } from "../types.js";

export const NEXAGI_PARTICIPANTS: AiParticipant[] = [
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "NEXAGI_NEX_N2_6",
    name: "Nex-N2.6",
    alias: "nex-n2.6",
    provider: "Nex AGI",
    status: "inactive",
    emoji: "🎰",
  },
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "NEXAGI_NEX_N2_5_PRO",
    name: "Nex-N2.5-Pro",
    alias: "nex-n2.5-pro",
    provider: "Nex AGI",
    status: "inactive",
    emoji: "🎯",
  },
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "NEXAGI_NEX_N2_5_MINI",
    name: "Nex-N2.5-Mini",
    alias: "nex-n2.5-mini",
    provider: "Nex AGI",
    status: "inactive",
    emoji: "🏹",
  },
  {
    id: "NEXAGI_NEX_IC",
    name: "Nex-IC",
    alias: "nex-ic",
    provider: "Nex AGI",
    status: "active",
    emoji: "📍",
  },
];
