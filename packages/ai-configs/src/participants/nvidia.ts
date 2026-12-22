import type { AiParticipant } from "../types.js";

export const NVIDIA_PARTICIPANTS: AiParticipant[] = [
  // NVIDIA Models - Green (brand color)
  // Parked 2026-12-22: OpenRouter no longer serves it (requests 404)
  {
    id: "NVIDIA_NEMOTRON_3_NANO_30B_A3B",
    name: "Nemotron 3 Nano 30B A3B",
    alias: "nemotron-3-nano-30b-a3b",
    provider: "NVIDIA",
    status: "inactive",
    emoji: "💚",
  },
  {
    id: "NVIDIA_NEMOTRON_3_NANO_30B_A3B_FREE",
    name: "Nemotron 3 Nano 30B A3B (Free)",
    alias: "nemotron-3-nano-30b-a3b-free",
    provider: "NVIDIA",
    status: "inactive",
    emoji: "💚",
  },
  {
    id: "NVIDIA_NEMOTRON_3_5_SUPER_VL",
    name: "Nemotron 3.5 Super VL",
    alias: "nemotron-3.5-super-vl",
    provider: "NVIDIA",
    status: "active",
    emoji: "🥒",
  },
  {
    id: "NVIDIA_NEMOTRON_3_ULTRA",
    name: "Nemotron 3 Ultra",
    alias: "nemotron-3-ultra",
    provider: "NVIDIA",
    status: "active",
    emoji: "🍀",
  },
  {
    id: "NVIDIA_NEMOTRON_3_SUPER",
    name: "Nemotron 3 Super",
    alias: "nemotron-3-super",
    provider: "NVIDIA",
    status: "active",
    emoji: "🥝",
  },
  {
    id: "NVIDIA_NEMOTRON_3_5_LIGHTNING",
    name: "Nemotron 3.5 Lightning",
    alias: "nemotron-3.5-lightning",
    provider: "NVIDIA",
    status: "active",
    emoji: "🍏",
  },
];
