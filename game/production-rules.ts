import type { DailyMountain } from "./daily";
import { matchRecallAnswers } from "./recall-matching";
import { createRunEngine, type RunEngine, type RunState, type Rules, type Validator } from "./run";

// Approved production rules (decisions D02-D04, Prompt 002 annex), version
// production-1. One universal mode: every legacy mode identifier maps to the
// same timers, thresholds, Rope and scoring, so historical journals keep
// their recorded mode value without ever being reinterpreted. Player-facing
// mode selection is removed only with the official-route integration (004);
// this module is not wired into any public route yet. Fixture and legacy
// Base Camp rule sets are unchanged and keep their own versions/replays.

export const productionRulesVersion = "production-1";

const universalTimeMs = { impossible: 20_000, recall: 60_000, finalFive: 45_000 } as const;

export const productionRules: Rules = {
  version: productionRulesVersion,
  countdownMs: 3_000,
  attempt: { starts: "firstTimedChallenge", durationMs: { standard: 900_000, extended: 900_000, untimed: 900_000 } },
  timeMs: { standard: universalTimeMs, extended: universalTimeMs, untimed: universalTimeMs },
  altitude: {
    start: 0, minimum: 0, maximum: 10_000,
    ridge: { gain: 600, loss: 300, floor: "stageStart" },
    summit: { gain: 640, loss: 320, floor: "stageStart" },
  },
  base: { interaction: "immediate", plausiblePass: true, correctAltitude: 800, plausibleAltitude: 100 },
  ridge: { cap: 10, passNet: 5, penalty: 1, ropeSeconds: { standard: 15, extended: 15, untimed: 15 } },
  summit: { cap: 5, passNet: 3, penalty: 1 },
};

// Shared challenge resolution identical in shape to the fixture validator but
// defined here so production wiring never imports fixture content: Base by
// stable option ID/classification, Summit by statement ID, Ridge by exact
// canonical/alias matching only (Answer Matching 07).
export const productionValidator: Validator = (challenge, values) => {
  if (challenge.kind === "impossible") {
    const option = challenge.options.find(({ id }) => id === values[0]);
    return option ? [{ value: option.text, id: option.id, classification: option.classification, explanation: option.explanation }] : [];
  }
  if (challenge.kind === "finalFive") return values.flatMap((value) => {
    const statement = challenge.statements.find(({ id }) => id === value);
    return statement ? [{ value: statement.text, id: statement.id, classification: statement.true ? "correct" : "incorrect",
      explanation: statement.explanation }] : [];
  });
  return matchRecallAnswers(challenge.answers, values);
};

export function productionEngine(mountain: DailyMountain): RunEngine {
  return createRunEngine(mountain, productionRules, productionValidator);
}

export type ProductionExpeditionOutcome = "expedition-ended" | "summit-conquered" | "perfect-expedition" | "expedition-expired";

/** Engine-level outcome distinction derived from committed results only. */
export function productionExpeditionOutcome(state: RunState): ProductionExpeditionOutcome | null {
  if (state.phase !== "complete") return null;
  if (state.outcome === "failed") return "expedition-ended";
  if (state.outcome === "abandoned") return "expedition-expired";
  return state.altitude === productionRules.altitude.maximum ? "perfect-expedition" : "summit-conquered";
}
