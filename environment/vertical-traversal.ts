import { KineticAscent, type AnswerOutcome } from "./kinetic-ascent";
import { goatScale, goatSilhouetteHeight } from "./goat-motion";

export const altitudeZones = [
  { name: "The Foothills", from: 0, color: "#768d68", life: .86, snow: 0, cloud: .03, wind: .12 },
  { name: "The Wildwood", from: 200, color: "#506f60", life: 1, snow: 0, cloud: .10, wind: .29 },
  { name: "The High Alps", from: 1000, color: "#71888c", life: .25, snow: .05, cloud: .19, wind: .48 },
  { name: "The Cloud Belt", from: 2500, color: "#829296", life: .06, snow: .20, cloud: 1, wind: .65 },
  { name: "The Frozen Heights", from: 4000, color: "#819eb4", life: 0, snow: .90, cloud: .38, wind: 1 },
  { name: "Above the Clouds", from: 6000, color: "#879cb2", life: 0, snow: 1, cloud: .13, wind: .72 },
  { name: "The Roof of the World", from: 8000, color: "#717f9e", life: 0, snow: .84, cloud: .05, wind: .88 },
] as const;
export const traversalWorld = { maximum: 10_000, zones: altitudeZones, blend: 185 } as const;
export const traversalFocus = 640;
export const traversalScale = (scroll: number) => 2.45 * scroll / 100;
/** Reference peak travel in CSS pixels at 60 Hz on the original 900 px viewport. */
export const traversalScrollPresets = { Original: 89, Extreme: 60, Cinematic: 40, Fluid: 25, Serene: 15 } as const;
export type TraversalScrollPreset = keyof typeof traversalScrollPresets;
export const defaultTraversal = {
  velocity: 24, acceleration: 22, deceleration: 57, momentum: 1.32, scroll: 100, cloud: 100,
  scrollPreset: "Extreme" as TraversalScrollPreset,
  goat: true, indicator: true, diagnostics: false, interval: 340, recallStart: 800, gain: 600, loss: 300,
  impossibleCorrect: 800, impossiblePlausible: 100, finalStart: 7700, finalGain: 460,
};
export type TraversalOptions = typeof defaultTraversal;
const formatMetres = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
export const metres = (altitude: number) => `${formatMetres.format(altitude)} m`;
export const unit = (value: number) => Math.max(0, Math.min(1, value));
export const soften = (value: number) => { const t = unit(value); return t * t * (3 - 2 * t); };
export const traversalDetail = (velocity: number) => 1 - soften((Math.abs(velocity) - 520) / 1480);
export const blend = (from: number, to: number, value: number) => from + (to - from) * value;
export function zoneAt(altitude: number) {
  for (let index = altitudeZones.length - 1; index > 0; index--) if (altitude >= altitudeZones[index].from) return index;
  return 0;
}

export function zoneBlend(altitude: number) {
  const { blend: width } = traversalWorld;
  const current = zoneAt(altitude);
  const next = Math.min(altitudeZones.length - 1, current + 1);
  const upper = altitudeZones[next].from;
  if (current !== next && altitude > upper - width) {
    return { low: current, high: next, mix: soften((altitude - upper + width) / (2 * width)) };
  }
  const lower = altitudeZones[current].from;
  if (current > 0 && altitude < lower + width) {
    return { low: current - 1, high: current, mix: soften((altitude - lower + width) / (2 * width)) };
  }
  return { low: current, high: current, mix: 0 };
}

type Step = { delta: number; outcome?: AnswerOutcome };
type Sequence = { start: number; steps: readonly Step[] };
export type GoatPhase = "idle" | "departure" | "offscreen" | "arrival" | "climbing" | "settled";
type GoatPresentation = {
  phase: GoatPhase; altitude: number; ledge: number; origin: number; age: number; progress: number; facing: number;
};
export type TraversalFrame = {
  altitude: number; earned: number; velocity: number;
  zone: number; entry: number; notice: number; running: boolean;
  goat: GoatPresentation;
};

/** The Lab supplies outcome deltas. A future game can drive the same motion with authoritative metre targets. */
export class VerticalTraversal {
  terrainSections = 0;
  private motion = this.motionAt(0);
  private next?: Sequence;
  private previous?: Sequence;
  private cursor = 0;
  private wait = 0;
  private remaining = 0;
  private playbackRate = 1;
  private listeners = new Set<(frame: TraversalFrame) => void>();
  private frame: TraversalFrame = { altitude: 0, earned: 0, velocity: 0, zone: 0, entry: 0, notice: 0, running: false,
    goat: { phase: "idle", altitude: 0, ledge: 0, origin: 0, age: 0, progress: 1, facing: 1 } };

  private motionAt(altitude: number) { return new KineticAscent(0, traversalWorld.maximum, traversalWorld.maximum, altitude); }

  getFrame = () => this.frame;
  subscribe = (listener: (frame: TraversalFrame) => void) => {
    this.listeners.add(listener);
    listener(this.frame);
    return () => { this.listeners.delete(listener); };
  };

  private publish() {
    const frame = this.frame;
    frame.altitude = this.motion.elevation;
    frame.earned = this.motion.target;
    frame.velocity = this.motion.velocity * this.playbackRate;
    const zone = zoneAt(frame.altitude);
    if (zone !== frame.zone) {
      frame.entry = altitudeZones[zone < frame.zone ? zone + 1 : zone].from;
      frame.zone = zone;
      this.remaining = 1.65;
    }
    frame.notice = this.remaining;
    frame.running = Boolean(this.next || this.motion.target !== this.motion.elevation || this.motion.velocity);
    for (const listener of this.listeners) listener(frame);
  }

  jump(altitude: number) {
    this.next = undefined;
    this.motion = this.motionAt(altitude);
    this.frame.zone = zoneAt(this.motion.elevation);
    this.restGoat(this.motion.elevation, "idle");
    this.remaining = 0;
    this.publish();
  }

  aim(altitude: number, outcome?: AnswerOutcome) {
    this.next = undefined;
    this.motion.moveTo(altitude, outcome);
    this.publish();
  }

  run(start: number, steps: readonly Step[]) {
    this.jump(start);
    this.previous = this.next = { start, steps };
    this.cursor = 0;
    this.wait = 0;
    this.publish();
  }

  replay() {
    if (this.previous) this.run(this.previous.start, this.previous.steps);
  }

  private restGoat(altitude: number, phase: "idle" | "settled") {
    const goat = this.frame.goat;
    Object.assign(goat, { phase, altitude, ledge: altitude, origin: altitude, age: 0, progress: 1,
      facing: phase === "idle" ? 1 : goat.facing });
  }

  private advanceGoat(seconds: number, options: TraversalOptions, reduced: boolean, goatHeight: number) {
    const goat = this.frame.goat;
    const { elevation, target, velocity } = this.motion;
    const moving = elevation !== target || velocity !== 0;
    if (reduced) {
      this.restGoat(elevation, moving || this.next ? "idle" : "settled");
      return;
    }
    const scale = traversalScale(options.scroll);
    const projecting = traversalFocus + (elevation - goat.altitude) * scale;
    if (goat.phase === "departure" && (projecting > 1000 + goatHeight || projecting < -24)) goat.phase = "offscreen";
    if (moving || this.next) return;
    if (goat.phase === "departure" || goat.phase === "offscreen") {
      const direction = Math.sign(elevation - goat.altitude);
      if (!direction) { this.restGoat(elevation, "settled"); return; }
      const travel = (direction >= 0 ? 1000 + goatHeight - traversalFocus : 674) / scale;
      goat.origin = elevation - direction * Math.min(Math.abs(elevation - goat.altitude), travel);
      goat.altitude = goat.origin;
      goat.ledge = elevation;
      goat.age = 0;
      goat.progress = 0;
      goat.phase = "arrival";
    }
    if (goat.phase === "arrival") {
      goat.age += seconds;
      if (goat.age >= .27) { goat.phase = "climbing"; goat.age = 0; goat.facing = Math.sign(goat.ledge - goat.origin); }
    } else if (goat.phase === "climbing") {
      goat.age += seconds;
      const distance = Math.abs(goat.ledge - goat.origin) * scale;
      goat.progress = unit(goat.age / Math.max(.72, distance / 155));
      // The local route eases into the footing without affecting earned or camera altitude.
      const t = goat.progress;
      const pace = t + Math.sin(t * 2 * Math.PI) * -.11;
      goat.altitude = blend(goat.origin, goat.ledge, pace);
      if (t === 1) this.restGoat(elevation, "settled");
    }
  }

  advance(seconds: number, options: TraversalOptions, reduced: boolean, goatHeight = goatSilhouetteHeight * goatScale(100)) {
    const phase = this.frame.goat.phase;
    if (!this.frame.running && this.remaining === 0 && phase !== "arrival" && phase !== "climbing") return;
    // A long browser stall should not advance the foreground an entire section in a single paint.
    seconds = Math.min(seconds, 1 / 24);
    // Stretch the visual sequence in time so terrain, altitude zones, and answer reveals stay in step.
    // Projection still scales world motion to the viewport. Weather and the goat use real elapsed time.
    this.playbackRate = reduced ? 1 : traversalScrollPresets[options.scrollPreset] / traversalScrollPresets.Original;
    const sequenceSeconds = seconds * this.playbackRate;
    this.remaining = Math.max(0, this.remaining - seconds);
    this.wait -= sequenceSeconds;
    if (this.next && this.wait <= 0) {
      const step = this.next.steps[this.cursor++];
      if (step) this.motion.moveTo(this.motion.target + step.delta, step.outcome);
      this.wait += options.interval / 1000;
      if (this.cursor >= this.next.steps.length) this.next = undefined;
    }
    // Capture departure before the first integrated movement, including very short gains.
    if (!reduced && (this.motion.target !== this.motion.elevation || this.motion.velocity)
      && phase !== "departure" && phase !== "offscreen") {
      this.frame.goat.phase = "departure";
      this.frame.goat.progress = 1;
    }
    if (this.motion.target !== this.motion.elevation || this.motion.velocity) this.motion.step(sequenceSeconds, options, reduced);
    this.advanceGoat(seconds, options, reduced, goatHeight);
    this.publish();
  }
}
