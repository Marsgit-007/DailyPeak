import type { PaletteId } from "./palettes";

export type LightingMode = "automatic" | "manual";

export type TerrainSettings = {
  seed: string;
  layers: number;
  height: number;
  ruggedness: number;
};

export type LightSettings = {
  sky: readonly [string, string, string] | null;
  sunX: number;
  sunY: number;
  sunSize: number;
  sunArc: number;
  sunIntensity: number;
  warmth: number;
  moonX: number;
  moonY: number;
  moonSize: number;
  moonPhase: number;
  moonlight: number;
  simultaneous: boolean;
  stars: number;
  glow: number;
  haze: number;
};

export type Settings = TerrainSettings & LightSettings & {
  palette: PaletteId;
  parallax: boolean;
};

export const defaults: Settings = {
  seed: "04192",
  palette: "lavender",
  layers: 6,
  height: 58,
  ruggedness: 43,
  sky: null,
  sunX: 52,
  sunY: 40,
  sunSize: 15,
  sunArc: 34,
  sunIntensity: 83,
  warmth: 72,
  moonX: 27,
  moonY: 27,
  moonSize: 8,
  moonPhase: 37,
  moonlight: 72,
  simultaneous: true,
  stars: 64,
  glow: 74,
  haze: 52,
  parallax: true,
};
