import type { AiParticipant } from "../types.js";

export const LLAMA_PARTICIPANTS: AiParticipant[] = [
  // Meta/Llama Models - Mountain animals
  {
    id: "LLAMA_LLAMA_3_3_70B_INSTRUCT",
    name: "Llama 3.3 70B Instruct",
    alias: "llama-3.3-70b",
    provider: "Meta",
    status: "active",
    emoji: "🦙",
  },
  // Parked 2026-11-23: delisted from OpenRouter
  {
    id: "LLAMA_LLAMA_3_3_70B_INSTRUCT_FREE",
    name: "Llama 3.3 70B Instruct (Free)",
    alias: "llama-3.3-70b-free",
    provider: "Meta",
    status: "inactive",
    emoji: "🦙",
  },
  {
    id: "LLAMA_LLAMA_4_MAVERICK",
    name: "Llama 4 Maverick",
    alias: "llama-4-maverick",
    provider: "Meta",
    status: "active",
    emoji: "🦬",
  },
  {
    id: "LLAMA_LLAMA_4_SCOUT",
    name: "Llama 4 Scout",
    alias: "llama-4-scout",
    provider: "Meta",
    status: "active",
    emoji: "🦌",
  },
];
