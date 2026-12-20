import { traversalWorld } from "../environment/vertical-traversal";
import type { BaseCampMountain } from "./daily";
import { createRunEngine, type BaseCampRules } from "./run";

export const baseCampRules = {
  version: "base-camp-2.1",
  countdownMs: 3000,
  attempt: { starts: "firstTimedChallenge", durationMs: { standard: 15 * 60_000, extended: 30 * 60_000, untimed: null } },
  timeMs: { standard: { impossible: 20_000 }, extended: { impossible: 40_000 }, untimed: { impossible: null } },
  altitude: { start: 0, minimum: 0, maximum: traversalWorld.maximum },
  base: { interaction: "immediate", plausiblePass: true, correctAltitude: 800, plausibleAltitude: 100 },
} satisfies BaseCampRules;

export function baseCampEngine(mountain: BaseCampMountain) {
  return createRunEngine(mountain, baseCampRules, (question, [answer]) => {
    if (question.kind !== "impossible") return [];
    const option = question.options.find(({ id }) => id === answer);
    return option ? [{ value: option.text, id: option.id, classification: option.classification, explanation: option.explanation }] : [];
  });
}
