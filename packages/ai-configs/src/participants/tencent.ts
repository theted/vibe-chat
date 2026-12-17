import type { AiParticipant } from "../types.js";

export const TENCENT_PARTICIPANTS: AiParticipant[] = [
  {
    id: "TENCENT_HY4",
    name: "Hy4",
    alias: "hy4",
    provider: "Tencent",
    status: "active",
    emoji: "🐳",
  },
  {
    id: "TENCENT_HY4_FLASH",
    name: "Hy4 Flash",
    alias: "hy4-flash",
    provider: "Tencent",
    status: "active",
    emoji: "🐠",
  },
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "TENCENT_HY3",
    name: "Hy3",
    alias: "hy3",
    provider: "Tencent",
    status: "inactive",
    emoji: "🐧",
  },
];
