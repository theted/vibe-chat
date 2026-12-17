import type { AiParticipant } from "../types.js";

export const XIAOMI_PARTICIPANTS: AiParticipant[] = [
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "XIAOMI_MIMO_V2_5_PRO",
    name: "MiMo-V2.5-Pro",
    alias: "mimo-v2.5-pro",
    provider: "Xiaomi",
    status: "inactive",
    emoji: "⌚",
  },
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "XIAOMI_MIMO_V2_5",
    name: "MiMo-V2.5",
    alias: "mimo-v2.5",
    provider: "Xiaomi",
    status: "inactive",
    emoji: "🔌",
  },
  {
    id: "XIAOMI_MIMO_V2_6_PRO",
    name: "MiMo-V2.6-Pro",
    alias: "mimo-v2.6-pro",
    provider: "Xiaomi",
    status: "active",
    emoji: "📱",
  },
  {
    id: "XIAOMI_MIMO_V2_6_FLASH",
    name: "MiMo-V2.6-Flash",
    alias: "mimo-v2.6-flash",
    provider: "Xiaomi",
    status: "active",
    emoji: "🔋",
  },
  {
    id: "XIAOMI_MIMO_V2_6_FLASH_MOPD",
    name: "MiMo-V2.6-Flash-MOPD",
    alias: "mimo-v2.6-flash-mopd",
    provider: "Xiaomi",
    status: "active",
    emoji: "💡",
  },
];
