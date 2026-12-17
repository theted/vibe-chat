import type { AiParticipant } from "../types.js";

export const BAIDU_PARTICIPANTS: AiParticipant[] = [
  {
    id: "BAIDU_ERNIE_5_5_FLASH_PREVIEW",
    name: "ERNIE 5.5 Flash Preview",
    alias: "ernie-5-5-flash",
    provider: "Baidu",
    status: "active",
    emoji: "🆕",
  },
  {
    id: "BAIDU_ERNIE_LIGHT_DT_1_0",
    name: "ERNIE Light DT 1.0",
    alias: "ernie-light-dt",
    provider: "Baidu",
    status: "active",
    emoji: "🏮",
  },
  // Parked 2026-10-13: delisted from OpenRouter (requests 404)
  {
    id: "BAIDU_ERNIE_4_5_VL_424B_A47B",
    name: "ERNIE 4.5 VL",
    alias: "ernie-4.5-vl",
    provider: "Baidu",
    status: "inactive",
    emoji: "🧸",
  },
];
