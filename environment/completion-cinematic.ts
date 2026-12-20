import type { MountainGeometry } from "./main-mountain";
import type { WorldCamera } from "./mountain-camera";
import { defaultReveal, projectReveal } from "./summit-reveal";
import { blend, soften, traversalWorld, unit, VerticalTraversal, zoneAt, type TraversalFrame, type TraversalOptions } from "./vertical-traversal";

export const completionPhases = {
  ascent: "Final ascent", cloud: "Entering the cloud", handoff: "Hidden renderer handoff",
  emerge: "Above the clouds", arrival: "Snowball arrives", quiet: "Summit hold",
  pullback: "Grand pullback", final: "Final composition",
} as const;
export type CompletionPhase = keyof typeof completionPhases;
export const defaultCompletion = {
  destination: 9400, cloud: 1.5, density: 65, emerge: 1, arrival: 2.7, quiet: .8, pullback: 5,
  zoom: 100, elevation: 0, reduced: false,
};
export type CompletionOptions = typeof defaultCompletion;
type Status = { phase: CompletionPhase | "idle"; paused: boolean };
export type CompletionFrame = {
  phase: Status["phase"]; progress: number; mountain: boolean; cloudY: number; cover: number;
  pullback: number; destination: number; reduced: boolean;
};

const nextPhase = {
  cloud: "handoff", handoff: "emerge", emerge: "arrival", arrival: "quiet", quiet: "pullback", pullback: "final",
} as const;
const climbStart = -420;
const approachMetres = 3200;
const staticStatus: Status = { phase: "idle", paused: false };

/** Presentation owns its own traversal. No operation touches the player's earned altitude. */
export class CompletionCinematic {
  readonly traversal = new VerticalTraversal();
  private status = staticStatus;
  private progress = 0;
  private statusListeners = new Set<() => void>();
  private listeners = new Set<(frame: CompletionFrame) => void>();
  private actorListeners = new Set<(frame: TraversalFrame) => void>();
  private frame: CompletionFrame = {
    phase: "idle", progress: 0, mountain: false, cloudY: -1600, cover: 0,
    pullback: 0, destination: defaultCompletion.destination, reduced: false,
  };
  private actor: TraversalFrame = { altitude: 0, earned: 0, velocity: 0, zone: 6, entry: 8000, notice: 0,
    running: false, goat: { phase: "offscreen", altitude: 0, ledge: 0, origin: climbStart, age: 0, progress: 0, facing: 1 } };

  getStatus = () => this.status;
  getFrame = () => this.frame;
  subscribeStatus = (listener: () => void) => {
    this.statusListeners.add(listener);
    return () => { this.statusListeners.delete(listener); };
  };
  subscribe = (listener: (frame: CompletionFrame) => void) => {
    this.listeners.add(listener);
    listener(this.frame);
    return () => { this.listeners.delete(listener); };
  };
  readonly arrival = {
    getFrame: () => this.actor,
    subscribe: (listener: (frame: TraversalFrame) => void) => {
      this.actorListeners.add(listener);
      listener(this.actor);
      return () => { this.actorListeners.delete(listener); };
    },
  };

  private publish(progress: number) {
    const { phase } = this.status;
    const f = this.frame;
    f.phase = phase;
    f.progress = progress;
    f.mountain = phase !== "idle" && phase !== "ascent" && phase !== "cloud";
    f.pullback = phase === "final" ? 1 : phase === "pullback" ? soften(progress) : 0;
    f.cloudY = f.reduced ? 500 : phase === "cloud" ? blend(-1600, 500, soften(progress))
      : phase === "emerge" ? blend(500, 2540, soften(progress)) : 500;
    f.cover = phase === "handoff" ? 1 : phase === "cloud" ? (f.reduced ? soften(progress) : 1)
      : phase === "emerge" ? (f.reduced ? 1 - soften(progress) : 1) : 0;
    const pose = this.actor.goat;
    pose.phase = phase === "arrival" ? "climbing"
      : phase === "quiet" || phase === "pullback" || phase === "final" ? "settled" : "offscreen";
    pose.progress = phase === "arrival" ? progress : pose.phase === "settled" ? 1 : 0;
    pose.altitude = blend(climbStart, 0, pose.progress - .11 * Math.sin(pose.progress * 2 * Math.PI));
    this.actor.zone = zoneAt(f.destination);
    for (const listener of this.listeners) listener(f);
    for (const listener of this.actorListeners) listener(this.actor);
  }

  private enter(phase: Status["phase"], paused = false, progress = 0) {
    this.progress = progress;
    this.status = { phase, paused };
    this.publish(progress);
    for (const listener of this.statusListeners) listener();
  }

  private prepare(destination: number, reduced: boolean) {
    this.frame.destination = Math.min(traversalWorld.maximum, Math.max(0, destination));
    this.frame.reduced = reduced;
  }

  play(destination: number, reduced: boolean, from?: number) {
    this.prepare(destination, reduced);
    const end = this.frame.destination;
    const start = from === undefined ? Math.max(0, end - approachMetres) : Math.max(0, Math.min(end, from));
    this.enter(reduced ? "cloud" : "ascent");
    if (reduced) this.traversal.jump(end);
    else this.traversal.run(start, Array.from({ length: 4 }, () => ({ delta: (end - start) / 4, outcome: "correct" })));
  }

  inspect(phase: CompletionPhase, destination: number) {
    this.prepare(destination, false);
    if (phase === "ascent") {
      this.play(destination, false);
      this.toggle();
      return;
    }
    this.enter(phase, phase !== "final", phase === "handoff" ? 0 : .5);
    this.traversal.jump(this.frame.destination);
  }

  skip(destination = this.frame.destination) {
    if (this.status.phase === "idle") {
      this.prepare(destination, false);
      this.traversal.jump(this.frame.destination);
    }
    this.enter("final");
  }

  reset() { this.enter("idle"); }

  toggle() {
    if (this.status.phase === "idle" || this.status.phase === "final") return;
    this.status = { ...this.status, paused: !this.status.paused };
    for (const listener of this.statusListeners) listener();
  }

  advance(seconds: number, options: CompletionOptions, traversal: TraversalOptions, goatHeight: number, reduced: boolean) {
    const { phase, paused } = this.status;
    if (paused || phase === "idle" || phase === "final") return;
    if (reduced && !this.frame.reduced) {
      if (this.frame.mountain) this.skip();
      else this.play(this.frame.destination, true);
      return;
    }
    if (phase === "ascent" || (phase === "cloud" && !this.frame.reduced)) {
      this.traversal.advance(seconds, traversal, false, goatHeight);
    }
    if (phase === "ascent") {
      const climb = this.traversal.getFrame();
      if (!climb.running || (climb.earned === this.frame.destination && this.frame.destination - climb.altitude <= 340)) {
        this.enter("cloud");
      }
      return;
    }
    const short = this.frame.reduced;
    const duration = phase === "cloud" ? short ? .24 : options.cloud * .83
      : phase === "handoff" ? short ? .12 : options.cloud * .17
      : short && phase === "emerge" ? .31 : options[phase];
    this.progress = unit(this.progress + seconds / Math.max(.01, duration));
    if (this.progress < 1 || (phase === "cloud" && this.traversal.getFrame().running)) this.publish(this.progress);
    else this.enter(short && phase === "emerge" ? "final" : nextPhase[phase]);
  }
}

export function completionCamera(world: MountainGeometry, viewport: { width: number; height: number },
  ledge: WorldCamera["target"], pullback: number, options: CompletionOptions): WorldCamera {
  const { width, height } = viewport;
  const close: WorldCamera = {
    width, height, target: ledge, screenX: .46, screenY: .64,
    scale: height / (world.height * .105),
  };
  if (!pullback) return close;
  const final = projectReveal(world, close, 1, { ...defaultReveal, zoom: options.zoom, elevation: options.elevation });
  const scale = close.scale * (final.scale / close.scale) ** pullback;
  const reframing = pullback * final.scale / scale;
  return {
    width, height,
    screenX: blend(close.screenX, final.screenX, pullback),
    screenY: blend(close.screenY, final.screenY, pullback),
    scale,
    target: {
      x: blend(close.target.x, final.target.x, reframing),
      elevation: blend(close.target.elevation, final.target.elevation, reframing),
    },
  };
}

export const completionActorUnit = (world: MountainGeometry) => world.height * .105 / 1000;

export function completionLedge(world: MountainGeometry) {
  const elevation = world.height * .956;
  const crossings = world.footprint.flatMap((a, index, points) => {
    const b = points[(index + 1) % points.length];
    return (a.elevation > elevation) !== (b.elevation > elevation)
      ? [blend(a.x, b.x, (elevation - a.elevation) / (b.elevation - a.elevation))] : [];
  });
  const x = crossings.length ? Math.max(...crossings) - 105 * completionActorUnit(world) : world.scenic.summitApproach.x;
  return { x, elevation };
}
