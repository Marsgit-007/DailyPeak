import type { Stage } from "./daily";
import type { RunState, StageResult } from "./run";

export type CompleteRunState = Extract<RunState, { phase: "complete" }>;

export type RunSummaryRow = {
  stage: Stage;
  label: "Base Camp" | "Ridge" | "Summit";
  status: "passed" | "failed" | "notReached" | "unresolved";
  result: StageResult | null;
  score: number | null;
  timedOut: boolean;
  ropeSeconds: number;
};

export type RunSummary = {
  outcome: CompleteRunState["outcome"];
  altitude: number;
  rows: readonly RunSummaryRow[];
};

const stages = [
  { stage: "impossible", label: "Base Camp" },
  { stage: "recall", label: "Ridge" },
  { stage: "finalFive", label: "Summit" },
] as const;

// Presentation only: rows are derived from the immutable results committed in
// a terminal run, in stage order, without rerunning validators or scoring.
// The type restricts callers to complete runs; the runtime guard keeps the
// recap unavailable if a non-terminal state ever reaches it (for example
// during active play, a delayed Summit reveal or an unfinished transition).
// A stage with no committed result after a failure is "notReached", while a
// missing result on an expired (abandoned) run is only "unresolved": expiry
// never fabricates a failed stage, a submission or a score.
export function runSummary(state: CompleteRunState): RunSummary | null {
  if (state.phase !== "complete") return null;
  const rows = stages.map(({ stage, label }): RunSummaryRow => {
    const result = state.results.find((entry) => entry.stage === stage) ?? null;
    if (!result) return {
      stage, label,
      status: state.outcome === "abandoned" ? "unresolved" : "notReached",
      result: null, score: null, timedOut: false, ropeSeconds: 0,
    };
    return {
      stage, label,
      status: result.passed ? "passed" : "failed",
      result,
      score: result.score,
      timedOut: result.timedOut,
      ropeSeconds: stage === "recall" ? result.ropeSeconds : 0,
    };
  });
  return { outcome: state.outcome, altitude: state.altitude, rows };
}
