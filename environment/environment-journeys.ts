import { journeys, type Journey } from "./journeys";
import type { WeatherTrack } from "./weather";

export type EnvironmentJourney = {
  lighting: Journey;
  weather: WeatherTrack;
  moonWildlife?: boolean;
};

export const environmentalJourneys = {
  frozen: {
    lighting: { ...journeys.frozen, description: "Snow gives way to warm morning light", seconds: 30 },
    weather: [
      [0, "mist", { cover: 0.52, fog: 0.28, wildlife: 0.06 }],
      [0.21, "lightSnow", { snow: 0.55 }],
      [0.48, "lightSnow", { snow: 0.36, cover: 0.43 }],
      [0.75, "partly", { cover: 0.22, fog: 0.16 }],
      [1, "clear", { fog: 0.06 }],
    ],
  },
  storm: {
    lighting: { ...journeys.emerald, name: "Above the Storm", description: "Passing rain opens onto clear alpine skies",
      start: 13.2, end: 16.5, seconds: 31 },
    weather: [
      [0, "overcast", { fog: 0.28, windX: 0.52 }],
      [0.18, "heavyRain", { rain: 0.81, storm: 0.34 }],
      [0.42, "lightRain", { rain: 0.34 }],
      [0.68, "partly", { cover: 0.57, fog: 0.20 }],
      [1, "clear"],
    ],
  },
  valley: {
    lighting: { ...journeys.emerald, name: "The Silent Valley", description: "Morning fog lifts from the lower ranges",
      start: 6.8, end: 10.4, seconds: 28 },
    weather: [
      [0, "fog", { fog: 0.97, fogHeight: 0.69 }],
      [0.32, "fog", { fog: 0.73, fogHeight: 0.48 }],
      [0.65, "mist", { fog: 0.32, fogHeight: 0.29 }],
      [1, "clear", { cover: 0.15, fog: 0.09 }],
    ],
  },
  lastLight: {
    lighting: { ...journeys.lastLight, description: "Drifting clouds, coral sunset, then a clear night", seconds: 31 },
    weather: [
      [0, "partly", { cover: 0.31 }],
      [0.38, "partly", { cover: 0.44, fog: 0.14 }],
      [0.64, "mist", { cover: 0.15, fog: 0.18 }],
      [1, "clear"],
    ],
  },
  autumn: {
    lighting: { ...journeys.lastLight, name: "The Autumn Passage", description: "Golden light, drifting leaves and lavender dusk",
      start: 16.25, end: 20, seconds: 31 },
    weather: [
      [0, "partly", { cover: 0.26, windX: 0.24, leaves: 0.24 }],
      [0.35, "partly", { cover: 0.37, windX: 0.42, gust: 0.51, leaves: 0.89 }],
      [0.67, "mist", { fog: 0.20, windX: 0.21, leaves: 0.47 }],
      [1, "clear", { fog: 0.08, leaves: 0.12 }],
    ],
  },
  moonlit: {
    lighting: { ...journeys.moonlit, name: "Moonlit Wilderness", description: "Cool moonlight, valley mist and distant birds",
      start: 0.9, end: 4.6, seconds: 32 },
    weather: [
      [0, "mist", { cover: 0.12, fog: 0.28, wildlife: 0.34 }],
      [0.39, "mist", { cover: 0.19, fog: 0.52, fogHeight: 0.36, wildlife: 0.59 }],
      [0.66, "mist", { cover: 0.24, fog: 0.41, wildlife: 0.62 }],
      [1, "clear", { cover: 0.10, fog: 0.14, wildlife: 0.30 }],
    ],
    moonWildlife: true,
  },
} satisfies Record<string, EnvironmentJourney>;

export type EnvironmentId = keyof typeof environmentalJourneys;
export const defaultEnvironment: EnvironmentId = "lastLight";

export function journeyProgress(hour: number, journey: Journey) {
  return Math.min(1, Math.max(0, (hour - journey.start) / (journey.end - journey.start)));
}
