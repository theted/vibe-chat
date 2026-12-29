import type { AiParticipant } from "../types.js";

export const MISTRAL_PARTICIPANTS: AiParticipant[] = [
  // Mistral AI Models - Wind/weather
  // Mistral Large 4 (end of list) took over the bare `mistral` alias and the tornado emoji
  // as the new flagship, so Large 3 moved to its own versioned alias.
  {
    id: "MISTRAL_MISTRAL_LARGE",
    name: "Mistral Large 3",
    alias: "mistral-large-3",
    provider: "Mistral AI",
    status: "active",
    emoji: "⛈️",
  },
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "MISTRAL_MISTRAL_MEDIUM",
    name: "Mistral Medium 3.1",
    alias: "mistral-medium",
    provider: "Mistral AI",
    status: "inactive",
    emoji: "🌬️",
  },
  {
    id: "MISTRAL_MISTRAL_SMALL",
    name: "Mistral Small 3.2",
    alias: "mistral-small",
    provider: "Mistral AI",
    status: "active",
    emoji: "💨",
  },
  // Parked 2026-10-13: not on OpenRouter, and the direct key fails
  {
    id: "MISTRAL_MAGISTRAL_MEDIUM",
    name: "Magistral Medium 1.2",
    alias: "magistral-medium",
    provider: "Mistral AI",
    status: "inactive",
    emoji: "🌩️",
  },
  // Parked 2026-10-13: not on OpenRouter, and the direct key fails
  {
    id: "MISTRAL_MAGISTRAL_SMALL",
    name: "Magistral Small 1.2",
    alias: "magistral-small",
    provider: "Mistral AI",
    status: "inactive",
    emoji: "☁️",
  },
  // Parked 2026-12-29: OpenRouter retires it on 2026-12-31
  {
    id: "MISTRAL_CODESTRAL",
    name: "Codestral",
    alias: "codestral",
    provider: "Mistral AI",
    status: "inactive",
    emoji: "🌊",
  },
  // Parked 2026-12-17: OpenRouter no longer serves it (requests 404)
  {
    id: "MISTRAL_DEVSTRAL",
    name: "Devstral 2",
    alias: "devstral",
    provider: "Mistral AI",
    status: "inactive",
    emoji: "🌧️",
  },
  // Parked 2026-10-13: not on OpenRouter, and the direct key fails
  {
    id: "MISTRAL_DEVSTRAL_SMALL",
    name: "Devstral Small 2",
    alias: "devstral-small",
    provider: "Mistral AI",
    status: "inactive",
    emoji: "🌫️",
  },
  {
    id: "MISTRAL_MINISTRAL_14B",
    name: "Ministral 3 14B",
    alias: "ministral-14b",
    provider: "Mistral AI",
    status: "active",
    emoji: "🌤️",
  },
  {
    id: "MISTRAL_MINISTRAL_8B",
    name: "Ministral 3 8B",
    alias: "ministral-8b",
    provider: "Mistral AI",
    status: "active",
    emoji: "🪶",
  },
  {
    id: "MISTRAL_MINISTRAL_3B",
    name: "Ministral 3 3B",
    alias: "ministral-3b",
    provider: "Mistral AI",
    status: "active",
    emoji: "🌈",
  },
  {
    id: "MISTRAL_MISTRAL_LARGE_4",
    name: "Mistral Large 4",
    alias: "mistral",
    provider: "Mistral AI",
    status: "active",
    emoji: "🌪️",
  },
  {
    id: "MISTRAL_MISTRAL_MEDIUM_3_5",
    name: "Mistral Medium 3.5",
    alias: "mistral-medium-3.5",
    provider: "Mistral AI",
    status: "active",
    emoji: "🌦️",
  },
  {
    id: "MISTRAL_MISTRAL_5_FLASH",
    name: "Mistral 5 Flash",
    alias: "mistral-5-flash",
    provider: "Mistral AI",
    status: "active",
    emoji: "⚡",
  },
  {
    id: "MISTRAL_MISTRAL_5_NANO",
    name: "Mistral 5 Nano",
    alias: "mistral-5-nano",
    provider: "Mistral AI",
    status: "active",
    emoji: "❄️",
  },
];
