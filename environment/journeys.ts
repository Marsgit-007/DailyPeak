type Hex = `#${string}`;
type Sky = readonly [Hex, Hex, Hex];
type Ranges = readonly [Hex, Hex, Hex];

export type Grade = {
  sky: Sky;
  ridges: Ranges;
  mist: Hex;
  ambient: number;
  haze: number;
  warmth: number;
  glow: number;
};

export type Keyframe = Grade & { hour: number; phase: string };

export const day: readonly Keyframe[] = [
  { hour: 0, phase: "Night", sky: ["#161D33", "#303A59", "#565A80"], ridges: ["#626785", "#3A4463", "#192334"], mist: "#888CAF", ambient: 0.08, haze: 0.39, warmth: 0.11, glow: 0.31 },
  { hour: 4.6, phase: "Pre-dawn", sky: ["#28304B", "#575675", "#A48CA0"], ridges: ["#85839F", "#555776", "#272A44"], mist: "#AFABC4", ambient: 0.19, haze: 0.60, warmth: 0.29, glow: 0.62 },
  { hour: 6.25, phase: "Sunrise", sky: ["#777B9E", "#CF9EA9", "#FAD2A5"], ridges: ["#B5A1AA", "#717687", "#303B4D"], mist: "#F5C8B9", ambient: 0.49, haze: 0.76, warmth: 0.91, glow: 0.86 },
  { hour: 8.5, phase: "Morning", sky: ["#87ABBC", "#C1D7D5", "#F4E0B8"], ridges: ["#B4C1AF", "#648580", "#294752"], mist: "#E2E8CB", ambient: 0.82, haze: 0.57, warmth: 0.40, glow: 0.47 },
  { hour: 12, phase: "Midday", sky: ["#739EB8", "#B6D3D6", "#E5E7C8"], ridges: ["#A5BBB1", "#618B82", "#2C534D"], mist: "#D6E7DB", ambient: 1, haze: 0.42, warmth: 0.19, glow: 0.25 },
  { hour: 15, phase: "Afternoon", sky: ["#87AAB1", "#C1D5C1", "#EDE0B2"], ridges: ["#BBC19F", "#6C917E", "#294E47"], mist: "#E2E7C6", ambient: 0.92, haze: 0.48, warmth: 0.43, glow: 0.41 },
  { hour: 17, phase: "Golden hour", sky: ["#A598A6", "#DCB0A0", "#FBDBAC"], ridges: ["#CBA99A", "#887581", "#3F344B"], mist: "#F2C4AA", ambient: 0.71, haze: 0.62, warmth: 0.84, glow: 0.78 },
  { hour: 18.55, phase: "Sunset", sky: ["#807998", "#C48493", "#F6AB83"], ridges: ["#BC8E9C", "#7D5D79", "#342B46"], mist: "#F6AC9E", ambient: 0.42, haze: 0.70, warmth: 1, glow: 0.94 },
  { hour: 19.7, phase: "Twilight", sky: ["#4E5277", "#82759C", "#C893A9"], ridges: ["#99829F", "#5F567D", "#292943"], mist: "#C89BB7", ambient: 0.21, haze: 0.55, warmth: 0.55, glow: 0.61 },
  { hour: 21.7, phase: "Night", sky: ["#1D2A47", "#38476B", "#636588"], ridges: ["#697595", "#435575", "#1D2A40"], mist: "#889ABC", ambient: 0.095, haze: 0.42, warmth: 0.18, glow: 0.36 },
];

export type Journey = {
  name: string;
  description: string;
  start: number;
  end: number;
  seconds: number;
  moonPeak: number;
  grade?: { sky: Sky; ridge: Hex; mist: Hex; strength: number };
};

export const journeys = {
  frozen: {
    name: "Frozen Dawn", description: "Cold pre-dawn to warm morning", start: 4.1, end: 9.1, seconds: 28, moonPeak: 1.35,
    grade: { sky: ["#728DB7", "#A4B8CD", "#FFDBB0"], ridge: "#7994AF", mist: "#CCDDE9", strength: 0.23 },
  },
  lastLight: {
    name: "The Last Light", description: "Golden hour to starry night", start: 16.65, end: 22.35, seconds: 29, moonPeak: 23.6,
    grade: { sky: ["#9F88AC", "#E2ACB1", "#FFD3A1"], ridge: "#BD879C", mist: "#E0A9BD", strength: 0.17 },
  },
  moonlit: {
    name: "Moonlit Ascent", description: "Deep night to lavender sunrise", start: 1.4, end: 6.65, seconds: 28, moonPeak: 3.65,
    grade: { sky: ["#716FA3", "#A89AC8", "#E7B9CE"], ridge: "#9483AD", mist: "#D1B7E0", strength: 0.25 },
  },
  emerald: {
    name: "Emerald Horizon", description: "Soft morning to luminous afternoon", start: 7.45, end: 15.65, seconds: 32, moonPeak: 1.6,
    grade: { sky: ["#8FB4AD", "#B9D6B8", "#F3EBBD"], ridge: "#759D7A", mist: "#DFE9BC", strength: 0.34 },
  },
  rose: {
    name: "Rose-Coloured Sky", description: "Pink sunrise to violet dusk", start: 5.65, end: 20.2, seconds: 39, moonPeak: 22.1,
    grade: { sky: ["#A68BAE", "#CD9DB8", "#FFBCB8"], ridge: "#AC799E", mist: "#F5B6CE", strength: 0.31 },
  },
  blue: {
    name: "Blue Hour", description: "Sunset to deep midnight", start: 18.25, end: 24, seconds: 27, moonPeak: 0.45,
    grade: { sky: ["#516995", "#7389B4", "#A8A6CC"], ridge: "#5A79AB", mist: "#9EADD4", strength: 0.31 },
  },
  fullDay: {
    name: "Full day", description: "A complete environmental cycle", start: 0, end: 24, seconds: 72, moonPeak: 1.4,
  },
} as const satisfies Record<string, Journey>;

export type JourneyId = keyof typeof journeys;
export const defaultJourney: JourneyId = "lastLight";
