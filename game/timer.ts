export const remainingMs = (deadline: number | null, now: number) => deadline === null ? null : Math.max(0, deadline - now);
export const expired = (deadline: number | null, now: number) => deadline !== null && now >= deadline;

/** Absolute timestamps persist. A monotonic clock protects a live session from wall-clock rollback. */
export function deadlineClock(wall: () => number, monotonic: () => number) {
  const start = wall();
  const origin = monotonic();
  let latest = start;
  return () => latest = Math.max(latest, wall(), start + Math.floor(monotonic() - origin));
}
