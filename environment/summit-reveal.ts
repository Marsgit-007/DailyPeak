import type { MountainGeometry } from "./main-mountain";
import type { WorldCamera } from "./mountain-camera";
import type { PaletteId } from "./palettes";
import { smooth, type WeatherControl, type WeatherPreset } from "./weather";

export const revealDurations = { Quick: 2500, Standard: 4000, Cinematic: 6000, Extended: 10000 } as const;
export const revealPacing = {
  balanced: { label: "Balanced", recognition: .072, rise: .23, cloud: .42, emerge: .57, pullback: .91 },
  clouds: { label: "Longer cloud crossing", recognition: .065, rise: .21, cloud: .52, emerge: .64, pullback: .92 },
  view: { label: "Earlier mountain view", recognition: .068, rise: .21, cloud: .36, emerge: .47, pullback: .86 },
} as const;

export type RevealOptions = {
  duration: number;
  pacing: keyof typeof revealPacing;
  zoom: number;
  elevation: number;
  clouds: boolean;
  intensity: number;
  flag: boolean;
  route: boolean;
  results: boolean;
  reduced: boolean;
};

export const defaultReveal: RevealOptions = {
  duration: 6000, pacing: "balanced", zoom: 100, elevation: 0,
  clouds: true, intensity: 60, flag: true, route: false, results: false, reduced: false,
};

type RevealPreset = {
  label: string;
  hour: number;
  palette: PaletteId;
  weather: WeatherPreset;
  bank: number;
  overrides?: Partial<Record<WeatherControl, number>>;
};

export const revealPresets = {
  golden: { label: "Golden Triumph", hour: 6.85, palette: "golden", weather: "partly", bank: 43 },
  midnight: { label: "Midnight Summit", hour: 22.4, palette: "midnight", weather: "mist", bank: 38 },
  storm: { label: "Above the Storm", hour: 15.6, palette: "glacier", weather: "heavyRain", bank: 100,
    overrides: { fog: 74, fogHeight: 63, cover: 100, cloudOpacity: 90, windSpeed: 73 } },
  frozen: { label: "Frozen Horizon", hour: 10.1, palette: "glacier", weather: "heavySnow", bank: 68,
    overrides: { cover: 72, snow: 81, fog: 37 } },
  lavender: { label: "Lavender Victory", hour: 18.45, palette: "lavender", weather: "mist", bank: 55 },
  emerald: { label: "Emerald Serenity", hour: 13.1, palette: "glacier", weather: "partly", bank: 32 },
} satisfies Record<string, RevealPreset>;

export type RevealPresetId = keyof typeof revealPresets;
export type RevealTiming = (typeof revealPacing)[keyof typeof revealPacing];
const limit = (value: number) => Math.max(0, Math.min(1, value));
export const phaseBlend = (progress: number, from: number, to: number) => smooth(limit((progress - from) / (to - from)));

export function revealPhase(progress: number, timing: RevealTiming) {
  if (progress < timing.recognition) return "Recognition";
  if (progress < timing.rise) return "Above the summit";
  if (progress < timing.cloud) return "Cloud passage";
  if (progress < timing.emerge) return "Clearing the clouds";
  if (progress < timing.pullback) return "Grand reveal";
  return "Final composition";
}

export function projectReveal(world: MountainGeometry, summit: WorldCamera, progress: number,
  options: RevealOptions, close = false): WorldCamera {
  const { width, height } = summit;
  const timing = revealPacing[options.pacing];
  const portrait = limit((1.23 - width / height) / .72);
  const bounds = world.bounds;
  const span = bounds.right - bounds.left;
  const center = (bounds.left + bounds.right) / 2;
  const pullback = phaseBlend(progress, close ? timing.recognition : timing.rise * .84, timing.pullback);
  const land = phaseBlend(progress, timing.cloud * .84, timing.pullback);
  const rise = phaseBlend(progress, close ? timing.recognition + .045 : timing.recognition, timing.cloud * .92);
  const settle = phaseBlend(progress, timing.pullback - .035, 1);
  const finalScale = Math.min(width * (.80 + portrait * .115) / span, height * .74 / (bounds.top - bounds.bottom));
  const scale = summit.scale * (finalScale * options.zoom / (100 * summit.scale)) ** pullback;
  const finalElevation = (bounds.top + bounds.bottom) / 2 + world.height * options.elevation / 100;
  const screenX = summit.screenX + (.54 - portrait * .04 - summit.screenX) * pullback;
  const screenY = summit.screenY + (.572 - summit.screenY) * pullback + (.024 - portrait * .008) * settle;
  return {
    width, height, screenX, screenY, scale,
    target: {
      x: summit.target.x + (center - summit.target.x) * land + world.height * .115 * rise * (1 - land),
      elevation: summit.target.elevation + (finalElevation - summit.target.elevation) * land
        + world.height * .245 * rise * (1 - land),
    },
  };
}
