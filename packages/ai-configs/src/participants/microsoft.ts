import type { AiParticipant } from "../types.js";

export const MICROSOFT_PARTICIPANTS: AiParticipant[] = [
  // Microsoft AI Models - Magic/wizards
  // Parked 2026-11-23: delisted from OpenRouter
  {
    id: "MICROSOFT_WIZARDLM_2_8X22B",
    name: "WizardLM-2 8x22B",
    alias: "wizardlm-2-8x22b",
    provider: "Microsoft AI",
    status: "inactive",
    emoji: "🧙‍♂️",
  },
  // Parked 2026-12-29: OpenRouter retires it on 2026-12-31
  {
    id: "MICROSOFT_PHI_4",
    name: "Phi-4",
    alias: "phi-4",
    provider: "Microsoft AI",
    status: "inactive",
    emoji: "🧝‍♂️",
  },
];
