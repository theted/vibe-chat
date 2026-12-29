/**
 * The line-drawn glyphs of the Icon component, on a 24 x 24 grid.
 */

interface IconGlyph {
  strokeWidth: number;
  paths: string[];
}

export const ICON_PATHS = {
  chat: {
    strokeWidth: 1.4,
    paths: ["M5 6.5h14v7H14.5L12 17l-2.5-3.5H5z", "M8.5 9.5h7", "M8.5 12h4"],
  },
  "arrow-down": {
    strokeWidth: 1.4,
    paths: ["M12 4.75v14.5", "M6 12.75l6 6 6-6"],
  },
  participants: {
    strokeWidth: 1.4,
    paths: [
      "M8.5 7.5a3.5 3.5 0 117 0 3.5 3.5 0 01-7 0z",
      "M5 18.5c0-3.59 2.91-6.5 6.5-6.5S18 14.91 18 18.5",
      "M19.5 9.5a2.25 2.25 0 10-4.5 0",
      "M19.5 18.25c0-1.98-1.05-3.7-2.62-4.62",
    ],
  },
  info: {
    strokeWidth: 1.4,
    paths: [
      "M12 4.5a7.5 7.5 0 11-3.54 14.21",
      "M12 8.5h.01",
      "M11.25 11.75h1.5v4",
      "M18 11.5a2 2 0 104 0 2 2 0 10-4 0z",
    ],
  },
  // Sliders rather than a gear: the rayed gear read as the sun icon
  // that the theme toggle uses
  cog: {
    strokeWidth: 1.6,
    paths: [
      "M4 8h9",
      "M17 8h3",
      "M13 8a2 2 0 104 0 2 2 0 10-4 0z",
      "M4 16h3",
      "M11 16h9",
      "M7 16a2 2 0 104 0 2 2 0 10-4 0z",
    ],
  },
  dashboard: {
    strokeWidth: 1.4,
    paths: [
      "M4.5 12.5h7v-7h-7v7z",
      "M12.5 19.5h7v-5h-7v5z",
      "M12.5 5.5h7v6h-7v-6z",
      "M4.5 19.5h7v-5h-7v5z",
    ],
  },
  login: {
    strokeWidth: 1.4,
    paths: [
      "M10.75 8.75l3.75 3.25-3.75 3.25",
      "M14.5 12H4.75",
      "M15.5 5.5h3.25a1.75 1.75 0 011.75 1.75v9.5a1.75 1.75 0 01-1.75 1.75H15.5",
    ],
  },
  logout: {
    strokeWidth: 1.4,
    paths: [
      "M15.5 5.5h3.25a1.75 1.75 0 011.75 1.75v9.5a1.75 1.75 0 01-1.75 1.75H15.5",
      "M10.5 8.75l3.75 3.25-3.75 3.25",
      "M14.25 12H4.5",
    ],
  },
  "chevron-right": {
    strokeWidth: 1.4,
    paths: ["M10 6.5l5.5 5.5L10 17.5"],
  },
  "chevron-down": {
    strokeWidth: 1.4,
    paths: ["M6.5 10l5.5 5.5 5.5-5.5"],
  },
  reply: {
    strokeWidth: 1.4,
    paths: ["M9.5 6.5L5 11l4.5 4.5", "M5 11h9a5 5 0 015 5v1.5"],
  },
  "x-mark": {
    strokeWidth: 1.4,
    paths: ["M7 7l10 10", "M17 7L7 17"],
  },
  plus: {
    strokeWidth: 1.4,
    paths: ["M12 6v12", "M6 12h12"],
  },
  send: {
    strokeWidth: 1.4,
    paths: ["M4.75 19.25L20 12 4.75 4.75 8 11.5l4 0.5-4 0.5z"],
  },
  sparkle: {
    strokeWidth: 1.4,
    paths: ["M12 4l1.5 3.5L17 9l-3.5 1.5L12 14l-1.5-3.5L7 9l3.5-1.5L12 4z"],
  },
  moon: {
    strokeWidth: 1.4,
    paths: [
      "M15.5 3.75a7.75 7.75 0 100 16.5 7.25 7.25 0 01-7.25-7.25 7.25 7.25 0 017.25-7.25z",
    ],
  },
  sun: {
    strokeWidth: 1.4,
    paths: [
      "M12 6.25a5.75 5.75 0 110 11.5 5.75 5.75 0 010-11.5z",
      "M12 2.5v1.5",
      "M12 20v1.5",
      "M4.22 4.22l1.06 1.06",
      "M18.72 18.72l1.06 1.06",
      "M2.5 12h1.5",
      "M20 12h1.5",
      "M4.22 19.78l1.06-1.06",
      "M18.72 5.28l1.06-1.06",
    ],
  },
  alert: {
    strokeWidth: 1.6,
    paths: [
      "M12 8.25v5.5",
      "M12 17.5h.01",
      "M3.75 19.25h16.5l-8.25-14.5-8.25 14.5z",
    ],
  },
} satisfies Record<string, IconGlyph>;

export type IconName = keyof typeof ICON_PATHS;
