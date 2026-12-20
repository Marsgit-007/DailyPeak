import type { Resolution } from "./run";

// Presentation only. Entries stay in the committed submission order produced
// for the locked result; revealing them never changes scoring or input.
//
// Steps run 0..total+1 for a non-empty result: step n (1..total) has revealed
// n entries, and the final step (total+1) is the summary. In particular the
// step that reveals the last entry still shows that entry individually
// (summary false); one further advance shows the summary. An empty result
// has no steps to take and is at the summary immediately.
const clampStep = (step: number, total: number) => {
  const count = Number.isFinite(step) ? Math.floor(step) : 0;
  const maximum = total > 0 ? total + 1 : 0;
  return Math.min(maximum, Math.max(0, count));
};

export function advanceSummitReveal(step: number, total: number): number {
  const maximum = Number.isFinite(total) && total > 0 ? Math.floor(total) + 1 : 0;
  const current = Number.isFinite(step) ? Math.floor(step) : 0;
  return Math.min(maximum, Math.max(0, current) + 1);
}

export function summitRevealView(result: { entries: readonly Resolution[] }, step: number) {
  const total = result.entries.length;
  const current = clampStep(step, total);
  const summary = total === 0 || current > total;
  const revealed = Math.min(current, total);
  return {
    total,
    revealed,
    allRevealed: total > 0 && revealed === total,
    summary,
    visible: result.entries.slice(0, revealed),
  };
}
