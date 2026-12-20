import type { MountainGeometry, Point } from "./main-mountain";
import { mountainCamera, type CameraSettings, type WorldCamera } from "./mountain-camera";
import { defaultReveal, projectReveal, type RevealOptions } from "./summit-reveal";
import { defaultKinetic, KineticAscent, simulateElevation, type AnswerOutcome, type KineticCue, type KineticOptions } from "./kinetic-ascent";

export const ascentDurations = { Quick: 800, Standard: 1500, Cinematic: 2500, Extended: 5000 } as const;
export const ascentEasings = { smooth: "Smooth", gentle: "Gentle", linear: "Linear" } as const;
const stages = ["base", "ridge", "summit"] as const;
const lerp = (a: number, b: number, t: number) => a * (1 - t) + b * t;
const bound = (value: number, max = 1) => Math.max(0, Math.min(max, value));

export type AscentOptions = {
  duration: number;
  speed: number;
  easing: keyof typeof ascentEasings;
  zoom: number;
  parallax: number;
  clouds: "off" | "weather" | "curated";
  guides: boolean;
  reduced: boolean;
};

export const defaultAscent: AscentOptions = {
  duration: 2500, speed: 1, easing: "smooth", zoom: 100, parallax: 75,
  clouds: "weather", guides: false, reduced: false,
};

type Entry = { settings: CameraSettings; weight: number; zoomReference: number };
export type KineticFrame = {
  elevation: number; target: number; velocity: number; targetVelocity: number;
  answered: number; count: number; outcome?: AnswerOutcome; curatedCloud: boolean; reduced: boolean;
};
export type AscentFrame = { position: number; entry?: Entry; kinetic?: KineticFrame; close?: boolean };
type Leg = { from: number; to: number; progress: number; easing: AscentOptions["easing"]; entry?: Entry };
type AscentStatus = AscentFrame & { playing: boolean; target: number };
type KineticRun = {
  world: MountainGeometry; motion: KineticAscent; answers: AnswerOutcome[]; answered: number;
  balance: number; untilAnswer: number; curatedCloud: boolean;
};

export function ascentTarget(world: MountainGeometry, position: number, entry?: Entry): Point {
  const upper = position > 1;
  const { base, ridge, summit } = world.anchors;
  const start = upper ? ridge : base;
  const end = upper ? summit : ridge;
  const first = upper ? lerp(world.scenic.ridgeLookout.x, world.route[7].x, .42)
    : lerp(world.route[2].x, world.route[5].x, .76);
  const second = upper ? lerp(world.route[10].x, world.scenic.summitApproach.x, .55)
    : lerp(world.route[5].x, ridge.x, .65);
  const t = upper ? position - 1 : position;
  const u = 1 - t;
  const point = {
    x: u ** 3 * start.x + 3 * u ** 2 * t * first + 3 * u * t ** 2 * second + t ** 3 * end.x,
    elevation: lerp(start.elevation, end.elevation, t),
  };
  if (entry) {
    point.x += (world.bounds.right - world.bounds.left) * entry.settings.horizontal / 200 * entry.weight;
    point.elevation += world.height * entry.settings.vertical / 200 * entry.weight;
  }
  return point;
}

export function positionAtElevation(world: MountainGeometry, fraction: number) {
  const { base, ridge, summit } = world.anchors;
  const elevation = fraction * world.height;
  return elevation < ridge.elevation
    ? bound((elevation - base.elevation) / (ridge.elevation - base.elevation))
    : 1 + bound((elevation - ridge.elevation) / (summit.elevation - ridge.elevation));
}

export function projectAscent(world: MountainGeometry, frame: AscentFrame, viewport: { width: number; height: number },
  zoom: number, reveal = defaultReveal): WorldCamera {
  const { position, entry } = frame;
  if (position > 2) {
    const summit = projectAscent(world, { position: 2, entry }, viewport, zoom);
    return projectReveal(world, summit, position - 2, reveal);
  }
  const leg = position > 1 ? 1 : 0;
  const t = position - leg;
  const start = mountainCamera(world, { framing: stages[leg], horizontal: 0, vertical: 0, zoom }, viewport);
  const end = mountainCamera(world, { framing: stages[leg + 1], horizontal: 0, vertical: 0, zoom }, viewport);
  const target = ascentTarget(world, position, entry);
  const opening = Math.sin(Math.PI * t) ** 2;
  let scale = lerp(start.scale, end.scale, t);
  // Open the view slightly in the middle of each climb, then settle at the gameplay zoom.
  scale *= 1 - opening * (leg === 0 ? .17 : .11);
  const portrait = bound((1.2 - viewport.width / viewport.height) / .64);
  const screenX = lerp(start.screenX, end.screenX, t) - opening * (.035 + portrait * .09);
  const screenY = lerp(start.screenY, end.screenY, t);
  if (entry) scale *= lerp(1, entry.settings.zoom / entry.zoomReference, entry.weight);
  return { ...viewport, target, scale, screenX, screenY };
}

export function projectKinetic(world: MountainGeometry, frame: AscentFrame, viewport: { width: number; height: number },
  magnification: number, reveal = defaultReveal): WorldCamera {
  if (frame.position > 2) {
    return projectReveal(world, projectKinetic(world, { position: 2 }, viewport, magnification), frame.position - 2, reveal, magnification > 1);
  }
  const shot = projectAscent(world, frame, viewport, 100);
  if (magnification === 1) return shot;
  shot.scale *= magnification * world.worldScale ** .70;
  const narrow = bound((1.2 - viewport.width / viewport.height) / .64);
  const ridge = Math.max(0, 1 - Math.abs(frame.position - 1) / .52);
  shot.screenX -= (magnification - 1) * ridge * (.032 + narrow * .024);
  const campsite = 1 - ease(bound(frame.position / .14), "gentle");
  if (campsite > 0) {
    const { shelter } = world;
    const campScale = Math.min(viewport.width * .32 / (1.79 * shelter.size), viewport.height * .44 / shelter.size);
    shot.scale = lerp(shot.scale, campScale * magnification / 2, campsite);
    shot.target.x += (shelter.point.x - world.anchors.base.x) * campsite;
    shot.screenY = lerp(shot.screenY, .66, campsite);
  }
  return shot;
}

function ease(t: number, easing: AscentOptions["easing"]) {
  if (easing === "linear") return t;
  if (easing === "gentle") return (1 - Math.cos(Math.PI * t)) / 2;
  return t * t * t * (10 + t * (-15 + 6 * t));
}

export class CinematicCamera {
  private frame: AscentFrame = { position: 0 };
  private status: AscentStatus = { playing: false, position: 0, target: 0 };
  private frames = new Set<(frame: AscentFrame) => void>();
  private listeners = new Set<() => void>();
  private legs: Leg[] = [];
  private playing = false;
  private request = 0;
  private previous = 0;
  private lastStatus = 0;
  private options = defaultAscent;
  private reveal = defaultReveal;
  private motionPreference = false;
  private kineticOptions = defaultKinetic;
  private kinetic?: KineticRun;
  private cues = new Set<(cue: KineticCue) => void>();

  constructor(close = false) {
    this.frame.close = close;
    this.status.close = close;
  }

  getFrame = () => this.frame;
  getStatus = () => this.status;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  subscribeFrame = (listener: (frame: AscentFrame) => void) => {
    this.frames.add(listener);
    listener(this.frame);
    return () => { this.frames.delete(listener); };
  };

  subscribeKineticCue = (listener: (cue: KineticCue) => void) => {
    this.cues.add(listener);
    return () => { this.cues.delete(listener); };
  };

  configure(options: AscentOptions, motionPreference: boolean, reveal = defaultReveal, kinetic = defaultKinetic) {
    this.options = options;
    this.motionPreference = motionPreference;
    this.reveal = reveal;
    this.kineticOptions = kinetic;
    if (!this.kinetic && this.playing && (this.reduced() || (reveal.reduced && this.status.target === 3))) this.view(this.status.target, this.frame.close);
  }

  private beginKinetic(world: MountainGeometry, position: number, answers: AnswerOutcome[] = []) {
    this.stopClock();
    this.legs = [];
    const starts = ascentTarget(world, position).elevation;
    const progress = answers.length > 0;
    this.kinetic = {
      world, answers: [...answers], answered: 0, balance: 0, untilAnswer: 0,
      curatedCloud: answers.length === 10 && answers.every((outcome) => outcome === "correct"),
      motion: new KineticAscent(progress ? starts : world.anchors.base.elevation, world.summit.elevation, world.height, starts,
        (cue) => { for (const listener of this.cues) listener(cue); }),
    };
    this.playing = progress;
    if (progress) this.advanceKinetic(0);
    else this.publishKinetic();
    this.visibilityChanged();
    this.publishStatus();
  }

  inspectKinetic(world: MountainGeometry, position: number) {
    this.beginKinetic(world, bound(position, 2));
  }

  syncKineticWorld(world: MountainGeometry) {
    if (this.kinetic && this.kinetic.world !== world) this.inspectKinetic(world, this.frame.position);
  }

  previewKinetic(world: MountainGeometry, answers: AnswerOutcome[]) {
    this.beginKinetic(world, 1, answers);
  }

  reportKineticCloud(strength: number) {
    if (this.playing) this.kinetic?.motion.reportCloud(strength);
  }

  private publishKinetic() {
    const run = this.kinetic!;
    const { elevation, target, velocity, targetVelocity } = run.motion;
    this.publishFrame({
      position: positionAtElevation(run.world, elevation / run.world.height),
      close: true,
      kinetic: { elevation, target, velocity, targetVelocity, answered: run.answered, count: run.answers.length,
        outcome: run.answers[run.answered - 1], curatedCloud: run.curatedCloud, reduced: this.reduced() },
    });
  }

  private advanceKinetic(elapsed: number) {
    const run = this.kinetic!;
    const { motion } = run;
    run.untilAnswer -= elapsed;
    if (run.answered < run.answers.length && run.untilAnswer <= 0) {
      const outcome = run.answers[run.answered++];
      // Keep the signed net balance even when the displayed elevation is clamped.
      run.balance += outcome === "correct" ? this.kineticOptions.gain : outcome === "incorrect" ? -this.kineticOptions.loss : 0;
      motion.moveTo(simulateElevation(motion.min, motion.max, run.balance), outcome);
      run.untilAnswer += this.kineticOptions.interval;
    }
    motion.step(elapsed / 1000, this.kineticOptions, this.reduced());
    this.publishKinetic();
    if (run.answered === run.answers.length && motion.elevation === motion.target) {
      motion.arrived();
      this.playing = false;
    }
  }

  private reduced() {
    return this.motionPreference || this.options.reduced;
  }

  private publishStatus() {
    this.status = {
      ...this.frame, playing: this.playing,
      target: this.legs.at(-1)?.to ?? this.frame.position,
    };
    for (const listener of this.listeners) listener();
  }

  private publishFrame(frame: AscentFrame) {
    this.frame = frame;
    for (const listener of this.frames) listener(frame);
  }

  adopt(settings: CameraSettings) {
    this.stopClock();
    this.kinetic = undefined;
    this.legs = [];
    const position = settings.framing === "ridge" ? 1 : settings.framing === "summit" ? 2 : 0;
    this.publishFrame({ position, entry: settings.framing === "full" ? undefined
      : { settings, weight: 1, zoomReference: this.options.zoom } });
    this.publishStatus();
  }

  view(position: number, close = false) {
    this.stopClock();
    this.kinetic = undefined;
    this.legs = [];
    this.publishFrame({ position: bound(position, 3), close });
    this.publishStatus();
  }

  go(target: 0 | 1 | 2 | 3) {
    if (this.reduced() || (target === 3 && this.reveal.reduced)) return this.view(target, this.frame.close);
    this.stopClock();
    this.kinetic = undefined;
    const from = this.frame.position;
    const stops = (from < target ? [1, 2] : [2, 1]).filter((stage) =>
      stage > Math.min(from, target) && stage < Math.max(from, target));
    stops.push(target);
    this.legs = stops.map((to, i) => ({ from: i ? stops[i - 1] : from, to, progress: 0,
      easing: Math.max(to, i ? stops[i - 1] : from) > 2 ? "linear" : this.options.easing,
      entry: i ? undefined : this.frame.entry }))
      .filter((leg) => leg.from !== leg.to || leg.entry);
    if (this.legs.length) this.play();
    else this.publishStatus();
  }

  preview() {
    this.view(0);
    this.go(2);
  }

  previewReveal(complete: boolean, close = this.frame.close) {
    if (complete) this.view(0, close);
    else if (this.frame.position !== 2) this.view(2, close);
    this.go(3);
  }

  playReveal() {
    if (this.legs.at(-1)?.to === 3) this.play();
    else if (this.frame.position < 2 || this.frame.position === 3) this.previewReveal(false);
    else this.go(3);
  }

  play() {
    const target = this.legs.at(-1)?.to;
    if (this.reduced() || (target === 3 && this.reveal.reduced)) return this.view(target ?? 2, this.frame.close);
    if (this.playing) return;
    if (!this.legs.length) {
      if (this.frame.position < 2) this.go(2);
      return;
    }
    this.playing = true;
    this.visibilityChanged();
    this.publishStatus();
  }

  pause() {
    this.stopClock();
    this.publishStatus();
  }

  private stopClock() {
    this.playing = false;
    this.visibilityChanged();
  }

  visibilityChanged = () => {
    if (this.request) cancelAnimationFrame(this.request);
    this.request = 0;
    this.previous = 0;
    if (this.playing && !document.hidden) this.request = requestAnimationFrame(this.tick);
  };

  private tick = (now: number) => {
    this.request = 0;
    if (!this.playing || document.hidden) return;
    const elapsed = this.previous ? now - this.previous : 0;
    this.previous = now;
    if (this.kinetic) this.advanceKinetic(elapsed);
    else this.advanceCinematic(elapsed);
    if (!this.playing || now - this.lastStatus > 100) {
      this.lastStatus = now;
      this.publishStatus();
    }
    if (this.playing) this.request = requestAnimationFrame(this.tick);
  };

  private advanceCinematic(elapsed: number) {
    const leg = this.legs[0];
    const revealing = Math.max(leg.from, leg.to) > 2;
    const distance = Math.abs(leg.to - leg.from);
    const duration = revealing ? this.reveal.duration * Math.max(.06, distance)
      : this.options.duration * Math.max(.27, distance) / this.options.speed;
    const progress = leg.progress = bound(leg.progress + elapsed / duration);
    const t = ease(progress, leg.easing);
    this.publishFrame({
      position: lerp(leg.from, leg.to, t),
      close: this.frame.close,
      entry: leg.entry && progress < 1 ? { ...leg.entry, weight: leg.entry.weight * (1 - t) } : undefined,
    });
    if (progress === 1) this.legs.shift();
    if (!this.legs.length) this.playing = false;
  }
}
