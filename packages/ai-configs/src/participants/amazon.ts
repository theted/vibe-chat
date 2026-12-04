import type { AiParticipant } from "../types.js";

export const AMAZON_PARTICIPANTS: AiParticipant[] = [
  // Amazon Models - Rainforest
  {
    id: "AMAZON_NOVA_2_LITE_V1",
    name: "Nova 2 Lite",
    alias: "nova-2-lite",
    provider: "Amazon",
    status: "active",
    emoji: "🦜",
  },
  {
    id: "AMAZON_NOVA_PRO_V1",
    name: "Nova Pro",
    alias: "nova-pro",
    provider: "Amazon",
    status: "active",
    emoji: "🌿",
  },
  // Parked 2026-10-15: Bedrock retired it ("reached the end of its life")
  {
    id: "AMAZON_NOVA_PREMIER_V1",
    name: "Nova Premier",
    alias: "nova-premier",
    provider: "Amazon",
    status: "inactive",
    emoji: "🦋",
  },
];
