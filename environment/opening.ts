import { soften, unit } from "./vertical-traversal";

export const approachSeconds = 4.4;

// The approach shares the atmospheric clock. Projection changes never enter the run journal.
export function openingShot(progress: number, aspect: number) {
  const t = unit(progress);
  const approach = soften(t);
  const turn = soften((t - .18) / .55);
  const settle = soften((t - .42) / .58);
  const portrait = unit((1.2 - aspect) / .6);
  const zoom = (3.9 + 1.3 * portrait) ** approach;
  const campScale = .27 + .73 * settle;
  // Pan toward the western shoulder, pushing the upper ridge past the top right.
  const summit = `translate(${500 + turn * zoom * (240 + portrait * 90)} ${790 - 94 * turn}) scale(${zoom}) translate(-500 -790)`;
  const camp = `translate(${500 + 148 * (1 - settle)} ${640 + 135 * (1 - settle)}) scale(${campScale}) translate(-500 -640)`;
  return { summit, camp, wide: 1 - soften((t - .42) / .24), close: soften((t - .38) / .24),
    trees: `translate(500 ${870 + 420 * turn}) scale(${1 + approach * 2.3}) translate(-500 -870)` };
}

export class OpeningCamera {
  private time = 0;
  private listeners = new Set<(progress: number) => void>();
  subscribe(listener: (progress: number) => void) {
    this.listeners.add(listener);
    listener(this.time / approachSeconds);
    return () => { this.listeners.delete(listener); };
  }
  reset() {
    this.time = 0;
    for (const listener of this.listeners) listener(0);
  }
  advance(seconds: number) {
    if (this.time === approachSeconds) return false;
    this.time = Math.min(approachSeconds, this.time + seconds);
    for (const listener of this.listeners) listener(this.time / approachSeconds);
    return this.time === approachSeconds;
  }
}
