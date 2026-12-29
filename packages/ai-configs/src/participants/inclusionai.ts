import type { AiParticipant } from "../types.js";

export const INCLUSIONAI_PARTICIPANTS: AiParticipant[] = [
  // Parked 2026-12-29: OpenRouter retires it on 2027-01-04
  {
    id: "INCLUSIONAI_LING_3_2_FLASH",
    name: "Ling 3.2 Flash",
    alias: "ling-3-2-flash",
    provider: "InclusionAI",
    status: "inactive",
    emoji: "🆕",
  },
  {
    id: "INCLUSIONAI_LING_3_2_AIR",
    name: "Ling 3.2 Air",
    alias: "ling-3-2-air",
    provider: "InclusionAI",
    status: "active",
    emoji: "✨",
  },
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "INCLUSIONAI_LING_3_0_FLASH_VL",
    name: "Ling 3.0 Flash VL",
    alias: "ling-3.0-flash-vl",
    provider: "InclusionAI",
    status: "inactive",
    emoji: "🔔",
  },
  // Parked 2026-12-29: OpenRouter no longer serves it (requests 404)
  {
    id: "INCLUSIONAI_LING_3_0_FLASH",
    name: "Ling 3.0 Flash",
    alias: "ling-3.0-flash",
    provider: "InclusionAI",
    status: "inactive",
    emoji: "🛎️",
  },
  {
    id: "INCLUSIONAI_LING_3_1_FLASH",
    name: "Ling 3.1 Flash",
    alias: "ling-3.1-flash",
    provider: "InclusionAI",
    status: "active",
    // Maracas: InclusionAI's bell emojis are taken, so this borrows another rattle
    emoji: "🪇",
  },
];
