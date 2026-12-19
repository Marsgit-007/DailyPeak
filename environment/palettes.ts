export const foundation = {
  parchment: "#F4F0E6",
  sage: "#829B86",
  alpine: "#34574D",
  glacier: "#74879E",
  lavender: "#A69BB7",
  coral: "#D59A85",
  midnight: "#24343F",
} as const;

export type Palette = {
  name: string;
  description: string;
  sky: readonly [string, string, string];
  light: string;
  glow: string;
  mist: string;
  ridges: readonly string[];
  darkSky?: boolean;
  timelineTint?: number;
};

export const palettes = {
  lavender: {
    name: "Lavender Dusk",
    description: "The last light settles across the ranges.",
    sky: [foundation.lavender, "#E0B8BD", "#F4C8AA"],
    light: "#FFEACB", glow: "#FFE0B2", mist: "#EAC4C5",
    ridges: ["#C69EA9", "#A2829A", "#836982", "#66536F", "#483C56", "#302B40"],
  },
  golden: {
    name: "Golden Dawn",
    description: "Warm light breaks over the alpine foothills.",
    sky: ["#BBA294", foundation.coral, "#F8DFA8"],
    light: "#FFF1C5", glow: "#FFDEA0", mist: "#EFD0A4",
    ridges: ["#CBAA92", "#AC927A", foundation.sage, "#637C6C", foundation.alpine, foundation.midnight],
    timelineTint: 0.25,
  },
  glacier: {
    name: "Glacier Morning",
    description: "Cool blue ridges rise into the morning light.",
    sky: ["#87A6BE", "#B9CDD8", "#E4E9ED"],
    light: "#F8F2DE", glow: "#F4F4DB", mist: "#D3E6EC",
    ridges: ["#B0C4CF", "#97AFBE", foundation.glacier, "#5F7993", "#405B74", foundation.midnight],
    timelineTint: 0.25,
  },
  midnight: {
    name: "Midnight Ascent",
    description: "Moonlight traces the high ridges.",
    sky: ["#20293F", "#3F4965", "#777692"],
    light: "#E4E5F1", glow: "#C4CCEA", mist: "#8E90AD",
    ridges: ["#696A85", "#545C77", "#454D6B", "#343D5A", foundation.midnight, "#171E2D"],
    darkSky: true,
    timelineTint: 0.25,
  },
} as const satisfies Record<string, Palette>;

export type PaletteId = keyof typeof palettes;
