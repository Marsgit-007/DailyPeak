import type { ClockFrame } from "./clock";
import { day, type Journey } from "./journeys";
import type { Palette } from "./palettes";
import type { LightSettings, LightingMode } from "./settings";

export type RGB = readonly [number, number, number];
export type Ramp = readonly [RGB, RGB, RGB];
type Orbit = { x: number; y: number; altitude: number };
type Body = Orbit & { radius: number; visible: number; glow: number };

export const mix = (a: number, b: number, amount: number) => a + (b - a) * amount;
export const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => value * value * (3 - 2 * value);
const step = (from: number, to: number, value: number) => ease(clamp((value - from) / (to - from)));
const hourOfDay = (hour: number) => ((hour % 24) + 24) % 24;

const colors = new Map<string, RGB>();
function rgb(hex: string): RGB {
  const known = colors.get(hex);
  if (known) return known;
  const value = Number.parseInt(hex.slice(1), 16);
  const parsed: RGB = [value >> 16, (value >> 8) & 255, value & 255];
  // Custom colour pickers can produce a stream of arbitrary colours.
  if (colors.size < 256) colors.set(hex, parsed);
  return parsed;
}

export function tint(a: RGB, b: RGB, amount: number): RGB {
  return [mix(a[0], b[0], amount), mix(a[1], b[1], amount), mix(a[2], b[2], amount)];
}

export const cssColor = (color: RGB) => `rgb(${color.map(Math.round).join(" ")})`;

function keyframes(hour: number) {
  const time = hourOfDay(hour);
  const nextIndex = day.findIndex((key) => key.hour > time);
  const first = day[nextIndex - 1] ?? day.at(-1)!;
  const next = day[nextIndex] ?? day[0];
  const end = nextIndex === -1 ? 24 : next.hour;
  const fraction = (time - first.hour) / (end - first.hour);
  return { first, next, fraction, progress: ease(fraction) };
}

export function phaseAt(hour: number) {
  const { first, next, fraction } = keyframes(hour);
  return fraction < 0.5 ? first.phase : next.phase;
}

function solarOrbit(hour: number, height: number): Orbit {
  const angle = (hour - 6) * Math.PI / 12;
  const altitude = Math.sin(angle);
  return { x: 0.508 - 0.224 * Math.cos(angle), y: 0.534 - altitude * height, altitude };
}

function lunarOrbit(hour: number, peak: number): Orbit {
  const angle = (hour - peak) * Math.PI / 12;
  const altitude = Math.cos(angle);
  return { x: 0.51 + 0.28 * Math.sin(angle), y: 0.534 - altitude * 0.265, altitude };
}

export function moonShape(phase: number) {
  const angle = 2 * Math.PI * phase / 100;
  const illumination = (1 - Math.cos(angle)) / 2;
  const waxing = phase <= 50;
  const radius = Math.abs(Math.cos(angle)).toFixed(4);
  const terminatorSweep = (illumination < 0.5) === waxing ? 0 : 1;
  return {
    illumination,
    d: `M0 -1 A1 1 0 0 ${waxing ? 1 : 0} 0 1 A${radius} 1 0 0 ${terminatorSweep} 0 -1Z`,
  };
}

export function moonPhaseName(phase: number) {
  if (phase === 0 || phase === 100) return "New moon";
  if (phase === 25) return "First quarter";
  if (phase === 50) return "Full moon";
  if (phase === 75) return "Last quarter";
  if (phase < 25) return "Waxing crescent";
  if (phase < 50) return "Waxing gibbous";
  return phase < 75 ? "Waning gibbous" : "Waning crescent";
}

export type LightingState = {
  sky: Ramp;
  ranges: Ramp | null;
  ambient: number;
  haze: number;
  mist: RGB;
  sunColor: RGB;
  moonColor: RGB;
  sun: Body;
  moon: Body;
  stars: number;
  twinkleTime: number;
  terrainWeather?: { veil: RGB; shadow: RGB; cool: number; fog: number; snow: number };
};

export function evaluateLighting(
  frame: ClockFrame, journey: Journey, mode: LightingMode, palette: Palette,
  settings: LightSettings, reducedMotion: boolean,
): LightingState {
  const automatic = mode === "automatic";
  const hour = hourOfDay(frame.hour);
  const { first, next, progress } = keyframes(frame.hour);
  const { grade } = journey;
  const intensity = settings.sunIntensity / 100;
  const ambient = automatic ? mix(first.ambient, next.ambient, progress) : palette.darkSky ? 0.11 : 0.67;
  const warmth = automatic ? mix(first.warmth, next.warmth, progress) : settings.warmth / 100;
  const sunOrbit = automatic ? solarOrbit(hour, settings.sunArc / 100)
    : { x: settings.sunX / 100, y: settings.sunY / 100, altitude: (53.4 - settings.sunY) / 34 };
  const moonOrbit = automatic ? lunarOrbit(hour, journey.moonPeak)
    : { x: settings.moonX / 100, y: settings.moonY / 100, altitude: (53.4 - settings.moonY) / 26.5 };
  const sunlight = automatic ? step(-0.23, 0.16, sunOrbit.altitude) : intensity;
  const scattering = automatic ? step(-0.37, 0.02, sunOrbit.altitude) : intensity;
  const moonlight = settings.moonlight / 100;
  const lunarFraction = (1 - Math.cos(2 * Math.PI * settings.moonPhase / 100)) / 2;
  const lunarPresence = step(-0.34, -0.075, moonOrbit.altitude)
    * (settings.simultaneous ? 1 : 1 - step(-0.07, 0.04, sunOrbit.altitude) * step(0, 0.12, sunlight));
  const glow = settings.glow / 100 * (automatic ? mix(first.glow, next.glow, progress) : 0.83);
  const haze = automatic ? mix(first.haze, next.haze, progress) : settings.haze / 100;
  const gradeWeight = (grade?.strength ?? 0) * mix(0.28, 1, ambient);
  const paletteWeight = (palette.timelineTint ?? 0) * mix(0.36, 1, ambient);
  const stops = settings.sky ?? palette.sky;
  const gradeSky = (index: 0 | 1 | 2) => {
    if (!automatic) return rgb(stops[index]);
    let result = tint(rgb(first.sky[index]), rgb(next.sky[index]), progress);
    if (grade) result = tint(result, rgb(grade.sky[index]), gradeWeight);
    return tint(result, rgb(palette.sky[index]), paletteWeight);
  };
  const gradeRidge = (index: 0 | 1 | 2) => {
    const color = tint(rgb(first.ridges[index]), rgb(next.ridges[index]), progress);
    return grade ? tint(color, rgb(grade.ridge), gradeWeight * (0.8 - index * 0.22)) : color;
  };
  const baselineMist = tint(rgb(first.mist), rgb(next.mist), progress);
  const mist = automatic ? (grade ? tint(baselineMist, rgb(grade.mist), gradeWeight) : baselineMist) : rgb(palette.mist);
  const starLight = ambient + (automatic ? 0 : sunlight * 0.48);
  return {
    sky: [gradeSky(0), gradeSky(1), gradeSky(2)],
    ranges: automatic ? [gradeRidge(0), gradeRidge(1), gradeRidge(2)] : null,
    ambient, haze, mist,
    sunColor: tint(rgb("#F5F4DE"), rgb("#FFC08E"), warmth),
    moonColor: tint(rgb("#C2D0F7"), rgb("#E6E1F1"), ambient * 0.62),
    sun: { ...sunOrbit, radius: settings.sunSize / 200,
      visible: automatic ? step(-0.37, -0.14, sunOrbit.altitude) : intensity,
      glow: glow * scattering * mix(1.2, 0.62, ambient) },
    moon: { ...moonOrbit, radius: settings.moonSize / 200,
      visible: lunarPresence * moonlight * mix(0.98, 0.35, ambient),
      glow: glow * lunarPresence * moonlight * lunarFraction * mix(0.84, 0.16, ambient) },
    stars: 1 - step(0.08, 0.41, starLight),
    twinkleTime: reducedMotion ? 0 : frame.elapsed,
  };
}

function paletteRidge(palette: Palette, depth: number): RGB {
  const position = depth * (palette.ridges.length - 1);
  return tint(rgb(palette.ridges[Math.floor(position)]), rgb(palette.ridges[Math.ceil(position)]), position % 1);
}

export function ridgeLighting(state: LightingState, palette: Palette, depth: number) {
  const terrain = paletteRidge(palette, depth);
  const position = depth * 2;
  const lower = depth < 0.5 ? 0 : 1;
  const authored = state.ranges;
  const unlit = authored
    ? tint(tint(authored[lower], authored[lower + 1], position - lower), terrain, mix(0.12, 0.25, state.ambient))
    : terrain;
  const weather = state.terrainWeather;
  const base = weather
    ? tint(tint(unlit, state.mist, (1 - depth) * (weather.fog * 0.28 + weather.snow * 0.15)),
      tint(weather.veil, weather.shadow, depth ** 1.7), weather.cool * mix(0.48, 0.30, depth))
    : unlit;
  const light = (1 - depth) * state.haze;
  const darkest = authored ? authored[2] : paletteRidge(palette, 1);
  const bottom = weather ? tint(darkest, weather.shadow, weather.cool * 0.26) : darkest;
  const haze = tint(state.mist, state.sunColor, state.sun.glow * 0.27);
  const moonMist = tint(state.mist, state.moonColor, 0.52);
  return {
    crest: cssColor(tint(base, haze, light * 0.13)),
    slope: cssColor(tint(base, haze, light * 0.67)),
    base: cssColor(tint(base, bottom, 0.22)),
    trees: cssColor(tint(base, bottom, 0.19)),
    valley: state.haze * (0.72 - depth * 0.49),
    sunMist: cssColor(tint(haze, state.sunColor, 0.38)),
    moonMist: cssColor(moonMist),
    sunMistOpacity: (0.08 + light * 0.58) * state.sun.glow,
    moonMistOpacity: (0.04 + light * 0.42) * state.moon.glow,
  };
}
