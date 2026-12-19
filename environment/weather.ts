import { clamp, mix } from "./lighting";
import { AdaptiveQuality, densityFor, FrameHistory } from "./frame-timing";

export type WeatherState = {
  cover: number;
  cloudOpacity: number;
  cloudSpeed: number;
  fog: number;
  fogHeight: number;
  windX: number;
  windY: number;
  gust: number;
  rain: number;
  snow: number;
  storm: number;
  leaves: number;
  wildlife: number;
};

const clear: WeatherState = {
  cover: 0, cloudOpacity: 0.5, cloudSpeed: 0.55, fog: 0, fogHeight: 0.32,
  windX: 0.13, windY: -0.025, gust: 0.11, rain: 0, snow: 0, storm: 0, leaves: 0, wildlife: 0.45,
};

export const weatherPresets = {
  clear: { name: "Clear skies", state: clear },
  partly: { name: "Partly cloudy", state: { ...clear, cover: 0.44, cloudOpacity: 0.60, windX: 0.23, wildlife: 0.58 } },
  overcast: { name: "Overcast", state: { ...clear, cover: 0.93, cloudOpacity: 0.76, fog: 0.15, windX: 0.29, wildlife: 0.26 } },
  mist: { name: "Light mist", state: { ...clear, cover: 0.20, fog: 0.33, fogHeight: 0.26, windX: 0.11, wildlife: 0.35 } },
  fog: { name: "Dense valley fog", state: { ...clear, cover: 0.25, fog: 0.91, fogHeight: 0.62, windX: 0.095, wildlife: 0.17 } },
  lightRain: { name: "Light rain", state: { ...clear, cover: 0.65, cloudOpacity: 0.73, fog: 0.25, windX: 0.32, gust: 0.23, rain: 0.40, wildlife: 0.13 } },
  heavyRain: { name: "Heavy rain", state: { ...clear, cover: 0.96, cloudOpacity: 0.88, fog: 0.49, fogHeight: 0.42, windX: 0.70, windY: 0.15, gust: 0.63, rain: 0.98, storm: 0.23, wildlife: 0 } },
  lightSnow: { name: "Light snowfall", state: { ...clear, cover: 0.53, fog: 0.19, fogHeight: 0.44, windX: 0.16, gust: 0.13, snow: 0.39, wildlife: 0.25 } },
  heavySnow: { name: "Heavy snowfall", state: { ...clear, cover: 0.82, cloudOpacity: 0.70, fog: 0.43, fogHeight: 0.44, windX: 0.43, windY: -0.19, gust: 0.42, snow: 0.96, wildlife: 0.03 } },
  storm: { name: "Distant storms", state: { ...clear, cover: 0.88, cloudOpacity: 0.87, fog: 0.25, windX: -0.48, windY: 0.05, gust: 0.43, rain: 0.08, storm: 0.94, wildlife: 0.05 } },
} satisfies Record<string, { name: string; state: WeatherState }>;

export type WeatherPreset = keyof typeof weatherPresets;
export type Effect = "clouds" | "fog" | "rain" | "snow" | "vegetation" | "leaves" | "wildlife" | "foreground";
export type Quality = "auto" | "high" | "balanced" | "low";
export type WeatherControl = "cover" | "cloudOpacity" | "cloudSpeed" | "fog" | "fogHeight" | "windSpeed" | "direction" | "gust" | "precipitation" | "rain" | "snow" | "leaves" | "vegetation" | "wildlife";
export type FogSettings = {
  distant: number; foreground: number | null; near: number | null; nearEnabled: boolean;
  scale: number; speed: number; turbulence: number; coverage: number; lighting: number;
};
export type WeatherEvent = "wildlife" | "gust" | "fogBank" | "passCloud" | "emerge";
export type WeatherTest = "rain" | "snow" | "leaves" | "valley" | "clouds" | "clear" | WeatherEvent;

export const intensityPresets = [
  [0, "Off"], [25, "Subtle"], [50, "Natural"], [75, "Dramatic"], [100, "Stress test"],
] as const;
export const weatherEventLength: Record<WeatherEvent, number> = {
  wildlife: 7.5, gust: 5.4, fogBank: 8.4, passCloud: 9.6, emerge: 8.4,
};
export type ActiveWeatherEvent = { kind: WeatherEvent; age: number; variant: number; direction: number };
export type AmbientReport = {
  counts: { rain: number; snow: number; leaves: number; wildlife: number };
  active: string[]; coverage: number;
  paintFps?: number;
  systems?: string;
};

export type WeatherOptions = {
  preset: WeatherPreset;
  automatic: boolean;
  duration: number;
  overrides: Partial<Record<WeatherControl, number>>;
  effects: Record<Effect, boolean>;
  quality: Quality;
  intensity: number;
  fogLayers: FogSettings;
  profiling: { lighting: boolean; particles: boolean; cameraFog: boolean; vegetation: boolean };
};

export const defaultWeather: WeatherOptions = {
  preset: "clear", automatic: true, duration: 4, overrides: {}, quality: "auto", intensity: 50,
  fogLayers: { distant: 68, foreground: null, near: null, nearEnabled: true, scale: 54,
    speed: 55, turbulence: 42, coverage: 58, lighting: 76 },
  profiling: { lighting: true, particles: true, cameraFog: true, vegetation: true },
  effects: { clouds: true, fog: true, rain: true, snow: true, vegetation: true, leaves: true, wildlife: true, foreground: true },
};

type WeatherKey = readonly [progress: number, preset: WeatherPreset, overrides?: Partial<WeatherState>];
export type WeatherTrack = readonly WeatherKey[];

export const smooth = (value: number) => value * value * (3 - 2 * value);
export const intensityGain = (percentage: number) => (percentage / 100) ** 0.67;

export function blendWeather(from: WeatherState, to: WeatherState, amount: number): WeatherState {
  const blend = (key: keyof WeatherState) => mix(from[key], to[key], amount);
  return {
    cover: blend("cover"), cloudOpacity: blend("cloudOpacity"), cloudSpeed: blend("cloudSpeed"),
    fog: blend("fog"), fogHeight: blend("fogHeight"), windX: blend("windX"), windY: blend("windY"),
    gust: blend("gust"), rain: blend("rain"), snow: blend("snow"), storm: blend("storm"),
    leaves: blend("leaves"), wildlife: blend("wildlife"),
  };
}

function keyWeather([, id, changes]: WeatherKey): WeatherState {
  return { ...weatherPresets[id].state, ...changes };
}

export function sampleWeather(track: WeatherTrack, progress: number) {
  const next = track.findIndex(([position]) => position > progress);
  if (next === -1) return keyWeather(track[track.length - 1]);
  if (next === 0) return keyWeather(track[0]);
  const first = track[next - 1];
  const last = track[next];
  return blendWeather(keyWeather(first), keyWeather(last), smooth((progress - first[0]) / (last[0] - first[0])));
}

export function weatherControlValue(state: WeatherState, key: WeatherControl) {
  if (key === "direction") return (Math.atan2(state.windY, state.windX) * 180 / Math.PI + 360) % 360;
  if (key === "windSpeed") return Math.hypot(state.windX, state.windY) * 100;
  if (key === "precipitation") return (state.rain + state.snow) * 100;
  if (key === "vegetation") return 100;
  return state[key] * 100;
}

export function applyOverrides(base: WeatherState, overrides: WeatherOptions["overrides"], preferSnow: boolean): WeatherState {
  const windSpeed = (overrides.windSpeed ?? weatherControlValue(base, "windSpeed")) / 100;
  const angle = (overrides.direction ?? weatherControlValue(base, "direction")) * Math.PI / 180;
  let { rain, snow } = base;
  if (overrides.precipitation !== undefined) {
    const amount = overrides.precipitation / 100;
    const fraction = rain + snow > 0.001 ? snow / (rain + snow) : +preferSnow;
    rain = amount * (1 - fraction);
    snow = amount * fraction;
  }
  return {
    ...base, rain: (overrides.rain ?? rain * 100) / 100, snow: (overrides.snow ?? snow * 100) / 100,
    leaves: (overrides.leaves ?? base.leaves * 100) / 100, windX: windSpeed * Math.cos(angle), windY: windSpeed * Math.sin(angle),
    cover: (overrides.cover ?? base.cover * 100) / 100,
    cloudOpacity: (overrides.cloudOpacity ?? base.cloudOpacity * 100) / 100,
    cloudSpeed: (overrides.cloudSpeed ?? base.cloudSpeed * 100) / 100,
    fog: (overrides.fog ?? base.fog * 100) / 100,
    fogHeight: (overrides.fogHeight ?? base.fogHeight * 100) / 100,
    gust: (overrides.gust ?? base.gust * 100) / 100,
    wildlife: (overrides.wildlife ?? base.wildlife * 100) / 100,
  };
}

export type WeatherFrame = {
  state: WeatherState;
  input: WeatherState;
  elapsed: number;
  presentation: number;
  progress: number;
  windX: number;
  windY: number;
  driftX: number;
  driftY: number;
  cloudDrift: number;
  quality: Exclude<Quality, "auto">;
  density: number;
  event: ActiveWeatherEvent | null;
  fps: number;
};

export class WeatherRuntime {
  private options: WeatherOptions;
  private track: WeatherTrack;
  private from: WeatherState;
  private blendAge = Infinity;
  private blendDuration = 0;
  readonly timing = new FrameHistory();
  private readonly adaptive = new AdaptiveQuality();
  private targetProgress = NaN;
  private targetValue?: WeatherState;
  private previousInput?: WeatherState;
  private scaled?: WeatherState;
  private gain = 1;
  private reduced = false;
  private activeEvent: { kind: WeatherEvent; started: number; variant: number; direction: number } | null = null;
  private serial = 0;
  private fps = 0;
  private report: AmbientReport = { counts: { rain: 0, snow: 0, leaves: 0, wildlife: 0 }, active: [], coverage: 0 };
  private frame: WeatherFrame;
  private listeners = new Set<(frame: WeatherFrame) => void>();

  constructor(options: WeatherOptions, track: WeatherTrack) {
    this.options = options;
    this.track = track;
    const state = this.target(0);
    this.from = state;
    this.frame = { state, input: state, elapsed: 0, presentation: 0, progress: 0, windX: state.windX, windY: state.windY,
      driftX: 0, driftY: 0, cloudDrift: 0, quality: "high", density: 1, event: null, fps: 0 };
  }

  getFrame = () => this.frame;
  getReport = () => this.report;
  reportAmbient(report: AmbientReport) { this.report = report; }

  trigger(kind: WeatherEvent) {
    const variant = this.serial++;
    const direction = Math.abs(this.frame.windX) < 0.05 ? (variant % 2 ? -1 : 1) : Math.sign(this.frame.windX);
    this.activeEvent = { kind, started: this.frame.elapsed, variant, direction };
    this.advance(0, this.frame.progress);
  }

  clearEvent(repaint = true) {
    this.activeEvent = null;
    if (repaint) this.advance(0, this.frame.progress);
  }

  settle() { this.blendAge = Infinity; }

  subscribe = (listener: (frame: WeatherFrame) => void) => {
    this.listeners.add(listener);
    listener(this.frame);
    return () => { this.listeners.delete(listener); };
  };

  private target(progress: number) {
    const key = this.options.automatic ? progress : 0;
    if (key === this.targetProgress && this.targetValue) return this.targetValue;
    const base = this.options.automatic ? sampleWeather(this.track, progress) : weatherPresets[this.options.preset].state;
    const prefersSnow = this.options.automatic
      ? this.track.some(([, preset, changes]) => (changes?.snow ?? weatherPresets[preset].state.snow) > 0)
      : weatherPresets[this.options.preset].state.snow > 0;
    this.targetProgress = key;
    this.targetValue = applyOverrides(base, this.options.overrides, prefersSnow);
    return this.targetValue;
  }

  setDeviceTier(tier: WeatherFrame["quality"]) {
    this.adaptive.setCeiling(tier);
  }

  suspend = () => {
    this.timing.reset();
    this.adaptive.suspend();
    this.fps = 0;
  };

  configure(options: WeatherOptions, track: WeatherTrack, progress: number, reduced: boolean) {
    const newTrack = track !== this.track;
    const blend = options.preset !== this.options.preset || options.automatic !== this.options.automatic;
    if (options.quality !== this.options.quality) this.adaptive.reset();
    this.options = options;
    this.track = track;
    this.reduced = reduced;
    this.targetValue = undefined;
    this.previousInput = undefined;
    this.gain = intensityGain(options.intensity);
    if (blend && !newTrack) {
      this.from = this.frame.input;
      this.blendAge = 0;
      this.blendDuration = options.duration;
    }
    if (newTrack || reduced || options.duration === 0) this.blendAge = Infinity;
    this.advance(0, progress);
  }

  restart(progress: number) {
    this.blendAge = Infinity;
    this.clearEvent(false);
    this.frame = { ...this.frame, elapsed: 0, driftX: 0, driftY: 0, cloudDrift: 0 };
    this.advance(0, progress);
  }

  advance(seconds: number, progress: number, observed = seconds) {
    const delta = this.reduced ? 0 : seconds;
    this.blendAge += delta;
    const target = this.target(progress);
    const amount = this.blendDuration === 0 || this.options.duration === 0 ? 1 : smooth(clamp(this.blendAge / this.blendDuration));
    const input = amount === 1 ? target : blendWeather(this.from, target, amount);
    const gain = this.gain;
    if (input !== this.previousInput || !this.scaled) {
      this.scaled = {
        ...input, cover: clamp(input.cover * gain), fog: clamp(input.fog * gain), rain: clamp(input.rain * gain),
        snow: clamp(input.snow * gain), storm: clamp(input.storm * gain), leaves: clamp(input.leaves * gain),
        wildlife: clamp(input.wildlife * gain), gust: clamp(input.gust * gain),
      };
      this.previousInput = input;
    }
    const state = this.scaled;
    const elapsed = this.frame.elapsed + delta;
    const cue = this.activeEvent;
    const age = cue ? (this.reduced ? 3.4 : elapsed - cue.started) : 0;
    const event = cue && age <= weatherEventLength[cue.kind] ? { kind: cue.kind, age, variant: cue.variant, direction: cue.direction } : null;
    if (cue && !event) this.activeEvent = null;
    const gust = 1 + state.gust * (0.39 * Math.sin(elapsed * 0.79) + 0.24 * Math.sin(elapsed * 1.83 + 1.6));
    const pulse = event?.kind === "gust" ? (0.24 + Math.sin(Math.PI * age / weatherEventLength.gust) * 0.85) * gain : 0;
    const direction = Math.atan2(input.windY, input.windX);
    const wind = clamp(Math.hypot(input.windX, input.windY) * gain * gust) + pulse;
    const windX = Math.cos(direction) * wind;
    const windY = Math.sin(direction) * wind;
    if (observed > 0) {
      this.timing.record(observed * 1000);
      this.fps = this.fps === 0 ? 1 / observed : mix(this.fps, 1 / observed, 0.035);
      if (this.options.quality === "auto" && !this.reduced) this.adaptive.sample(observed);
    }
    const quality = this.options.quality === "auto" ? this.adaptive.current : this.options.quality;
    const density = this.reduced ? densityFor[quality]
      : mix(this.frame.density, densityFor[quality], 1 - Math.exp(-delta * 3.8));
    this.frame = {
      state, input, elapsed, presentation: this.frame.presentation + observed,
      progress, windX, windY, event, fps: this.fps, quality, density,
      driftX: this.frame.driftX + delta * (this.frame.windX + windX) / 2,
      driftY: this.frame.driftY + delta * (this.frame.windY + windY) / 2,
      cloudDrift: this.frame.cloudDrift + delta * ((this.frame.windX + windX) / 2) * state.cloudSpeed,
    };
    this.listeners.forEach((listener) => listener(this.frame));
  }
}
