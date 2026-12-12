import type { AiParticipant } from "../types.js";

export const SAKANA_PARTICIPANTS: AiParticipant[] = [
  // Parked 2026-12-12: 404 'no endpoints' from our region, as with the other Sakana models
  {
    id: "SAKANA_SAKANA_NAMAZU",
    name: "Sakana Namazu",
    alias: "namazu",
    provider: "Sakana AI",
    status: "inactive",
    emoji: "🆕",
  },
  // Parked 2026-10-14: Sakana blocks requests from our region (OpenRouter 403)
  {
    id: "SAKANA_FUGU_MAX",
    name: "Fugu Max",
    alias: "fugu-max",
    provider: "Sakana AI",
    status: "inactive",
    emoji: "🐟",
  },
  // Parked 2026-10-14: Sakana blocks requests from our region (OpenRouter 403)
  {
    id: "SAKANA_FUGU_ULTRA_V2",
    name: "Fugu Ultra v2",
    alias: "fugu-ultra-v2",
    provider: "Sakana AI",
    status: "inactive",
    emoji: "🐡",
  },
];
