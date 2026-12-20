import type { GoatConcept, GoatLimb, GoatPoint } from "./goat-designs";

export const goatClips = { idle: "Idle", walk: "Walking", climb: "Climbing", leap: "Small leap", settle: "Settling" } as const;
export type GoatClip = keyof typeof goatClips;
export type GoatOptions = { concept: GoatConcept; scale: number; facing: "auto" | "left" | "right"; idleBehaviours: boolean };
export const defaultGoat: GoatOptions = { concept: "snowball-refined", scale: 100, facing: "auto", idleBehaviours: true };
export const goatSilhouetteHeight = 92;
export const goatScale = (percent: number) => .86 * percent / 100;

/** The lab's shared playback clock drives this channel. The actor owns its local pose. */
export class GoatAnimation {
  clip: GoatClip = "idle";
  revision = 0;
  private listeners = new Set<(seconds: number) => void>();

  play(clip: GoatClip) {
    this.clip = clip;
    this.revision++;
    this.advance(0);
  }

  advance(seconds: number) {
    for (const listener of this.listeners) listener(seconds);
  }

  subscribe(listener: (seconds: number) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
}

const limit = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => { const n = limit(t); return n * n * (3 - 2 * n); };
const pulse = (time: number, start: number, end: number) => Math.sin(Math.PI * limit((time - start) / (end - start)));
const radians = Math.PI / 180;
const gaitOffsets = [0, .74, .5, .24];

export function previewGoat(clip: GoatClip, time: number) {
  const duration = clip === "walk" ? 2.25 : clip === "climb" ? 2.6 : clip === "leap" ? .88 : .75;
  const progress = limit(time / duration);
  if (clip === "idle" || progress === 1) {
    return { clip: "idle" as const, move: clip === "walk" || clip === "climb" ? 38 : clip === "leap" ? 27 : 0, progress, weight: 0 };
  }
  const move = clip === "walk" || clip === "climb" ? 38 * ease(progress)
    : clip === "leap" ? 27 * ease((progress - .24) / .49) : 0;
  return { clip, move, progress, weight: ease(progress * 6) * ease((1 - progress) * 5) };
}

/** Stance moves a hoof behind the body; only swing lifts it clear of the ground. */
export function goatStep(leg: number, travel: number, weight: number, climbing: boolean): GoatPoint {
  const cycle = travel / (climbing ? 28 : 24) + gaitOffsets[leg];
  const phase = cycle - Math.floor(cycle);
  const reach = (climbing ? 6 : 8) * weight;
  const stance = .68;
  if (phase < stance) return [reach * (1 - 2 * phase / stance), 0];
  const swing = (phase - stance) / (1 - stance);
  return [reach * (2 * ease(swing) - 1), -Math.sin(Math.PI * swing) * (climbing ? 7 : 5) * weight];
}

export function goatExpression(time: number, moving: boolean, behaviours: boolean, grazing: boolean, variation: number) {
  const blinkTime = (time + variation * .73) % 5.7;
  const blink = 1 - .91 * pulse(blinkTime, 4.52, 4.68);
  const breath = Math.sin(time * 2.7 + variation) * (moving ? .12 : .54);
  const interval = 11.7 + variation * 1.17;
  const moment = time % interval;
  const beat = Math.floor(time / interval + variation) % 5;
  const cue = moving || !behaviours ? 0 : pulse(moment, 5.8, 8.6);
  const head = Math.sin(time * .93 + variation) * .82
    + cue * (beat === 0 ? -10 : beat === 1 ? -4 : beat === 2 ? grazing ? 16 : 10 : beat === 3 ? 5 : 0);
  const ear = cue * (beat === 4 ? 13 * Math.sin(moment * 12) : -4);
  const glance = beat === 1 ? cue * -.9 : 0;
  return { breath, head, ear, glance, blink, tail: Math.sin(time * 1.07) * 1.7 + cue * 2 };
}

/** Solve each pair of limb segments from a shoulder or hip to the planted hoof. */
export function goatLeg(hip: GoatPoint, foot: GoatPoint, torsoY: number, lean: number, bend: number, limb: GoatLimb) {
  const { upper: thigh, lower: shin } = limb;
  const pivotY = -35;
  const sin = Math.sin(lean * radians);
  const cos = Math.cos(lean * radians);
  const x = hip[0] * cos - (hip[1] - pivotY) * sin;
  const y = torsoY + pivotY + hip[0] * sin + (hip[1] - pivotY) * cos;
  const direction = Math.atan2(foot[1] - y, foot[0] - x);
  const distance = Math.max(Math.abs(thigh - shin) + .01, Math.min(thigh + shin - .01, Math.hypot(foot[0] - x, foot[1] - y)));
  const upper = direction + bend * Math.acos((thigh ** 2 + distance ** 2 - shin ** 2) / (2 * thigh * distance));
  const kneeX = x + Math.cos(upper) * thigh;
  const kneeY = y + Math.sin(upper) * thigh;
  const footX = x + Math.cos(direction) * distance;
  const footY = y + Math.sin(direction) * distance;
  const lower = Math.atan2(footY - kneeY, footX - kneeX);
  return { x, y, upper: upper / radians - 90, kneeX, kneeY, lower: lower / radians - 90, footX, footY };
}
