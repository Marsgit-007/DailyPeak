import { environmentalJourneys, type EnvironmentJourney } from "./environment-journeys";
import { clamp, tint, type LightingState } from "./lighting";
import { journeys } from "./journeys";

// The date suffix of the immutable daily seed selects a grade. Reuse the
// published weather track and the same clock throughout the expedition.
const lighting = [
  { ...journeys.lastLight, start: 16.65, end: 22.1, seconds: 44 },
  { ...journeys.rose, start: 6.8, end: 9, seconds: 44 },
  { ...journeys.frozen, start: 8.3, end: 11, seconds: 44 },
  { ...journeys.moonlit, start: 1.5, end: 4, seconds: 44 },
];
export function expeditionJourney(daily: { seed: string; scenario: keyof typeof environmentalJourneys }): EnvironmentJourney {
  const index = Number(daily.seed.slice(-2)) % lighting.length;
  const track = environmentalJourneys[daily.scenario];
  return { lighting: lighting[index] ?? track.lighting, weather: track.weather };
}

// Look across the valley towards the light. Keep the visible part of the
// orbit in the open sky west of the climbing wall, independent of elevation.
export function lightValley(light: LightingState, portrait: number): LightingState {
  const { sun, moon, sky, ambient } = light;
  const warmth = clamp((.86 - ambient) * 3) * sun.visible;
  const dawn = sun.x < .5;
  const luminous = tint(light.sunColor, [255, 184, 107], dawn ? .52 : .17);
  const night = clamp((.45 - ambient) * 3);
  return {
    ...light,
    sky: [
      tint(tint(sky[0], dawn ? [39, 83, 124] : [64, 49, 105], .72), [12, 23, 58], night * .84),
      tint(tint(sky[1], dawn ? [255, 154, 97] : [235, 124, 149], warmth * .72), [51, 67, 126], night * .72),
      tint(sky[2], luminous, warmth * .63),
    ],
    mist: tint(light.mist, luminous, warmth * .42),
    sunColor: luminous,
    sun: { ...sun, x: .22 + (sun.x - .5) * .17 - portrait * .082,
      y: .112 + sun.y * .68 + portrait * .046, radius: .082 - portrait * .023,
      visible: clamp(sun.visible * 1.45), glow: clamp(sun.glow * 1.75) },
    moon: { ...moon, x: .23 + (moon.x - .5) * .24 - portrait * .08,
      y: .125 + moon.y * .72 + portrait * .055, radius: .056 - portrait * .013,
      visible: clamp(moon.visible * 1.28), glow: clamp(moon.glow * 2.8) },
  };
}
