import type { AiParticipant } from "../types.js";

export const STEPFUN_PARTICIPANTS: AiParticipant[] = [
  {
    id: "STEPFUN_STEP_5",
    name: "Step 5",
    alias: "step-5",
    provider: "StepFun",
    status: "active",
    emoji: "🆕",
  },
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "STEPFUN_STEP_5_PREVIEW",
    name: "Step 5 Preview",
    alias: "step-5-preview",
    provider: "StepFun",
    status: "inactive",
    emoji: "🪜",
  },
  {
    id: "STEPFUN_STEP_3_7_FLASH",
    name: "Step 3.7 Flash",
    alias: "step-3.7-flash",
    provider: "StepFun",
    status: "active",
    emoji: "🥾",
  },
  // Parked 2026-11-23: delisted from OpenRouter
  {
    id: "STEPFUN_STEP_3_5_FLASH",
    name: "Step 3.5 Flash",
    alias: "step-3.5-flash",
    provider: "StepFun",
    status: "inactive",
    emoji: "🧗",
  },
];
