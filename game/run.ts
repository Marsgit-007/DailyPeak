import { traversalWorld } from "../environment/vertical-traversal";
import { challenges, normaliseAnswer, type Challenge, type PlayableMountain, type Stage } from "./daily";
import { expired, remainingMs } from "./timer";

export type Mode = "standard" | "extended" | "untimed";
type AltitudeRule = { gain: number; loss: number; floor: "stageStart" | "minimum" };
export type Rules = {
  version: string;
  countdownMs: number;
  attempt: { starts: "run" | "firstTimedChallenge"; durationMs: Record<Mode, number | null> };
  timeMs: Record<Mode, Record<Stage, number | null>>;
  altitude: { start: number; minimum: number; maximum: number; ridge: AltitudeRule; summit: AltitudeRule | null };
  // Production rules omit the legacy Base scores: a Base result then reports
  // score null (altitude is the authoritative outcome, no aggregate score).
  base: { interaction?: "immediate"; plausiblePass: boolean; correctScore?: number; plausibleScore?: number;
    correctAltitude: number; plausibleAltitude: number };
  ridge: { cap: number; passNet: number; penalty: number; ropeSeconds: Record<Mode, number> };
  summit: { cap: number; passNet: number; penalty: number };
};
export type BaseCampRules = Omit<Rules, "base" | "ridge" | "summit" | "altitude" | "timeMs"> & {
  base: Omit<Rules["base"], "correctScore" | "plausibleScore"> & { interaction: "immediate" };
  timeMs: Record<Mode, Pick<Rules["timeMs"][Mode], "impossible">>;
  altitude: Pick<Rules["altitude"], "start" | "minimum" | "maximum">;
  ridge?: undefined;
  summit?: undefined;
};
export type Resolution = { value: string; id?: string; classification: "correct" | "incorrect" | "plausibleWrong" | "impossible" | "duplicate"; explanation?: string };
export type Validator = (challenge: Challenge, submissions: readonly string[]) => readonly Resolution[];
export type Submission =
  | { kind: "impossible"; option: string | null }
  | { kind: "recall"; guesses: readonly string[] }
  | { kind: "finalFive"; statements: readonly string[] };
type CategoryStage = Exclude<Stage, "finalFive">;
export type StageResult = {
  stage: Stage; challenge: string; entries: readonly Resolution[]; submission: Submission;
  score: number | null; passed: boolean; timedOut: boolean; lockedAt: number; ropeSeconds: number; from: number; to: number;
};
type Context = { mode: Mode; startedAt: number; expiresAt: number | null; altitude: number; results: readonly StageResult[] };
export type VisualRequest = {
  id: string; kind: "traversal" | "reveal"; from: number; to: number;
  steps: readonly { delta: number; outcome?: "correct" | "incorrect" }[];
};
export type RunState = { phase: "intro" } | (Context & (
  | { phase: "category"; stage: CategoryStage }
  | { phase: "summitIntro" }
  | { phase: "countdown"; stage: Stage; challenge: string; opensAt: number }
  | { phase: "active"; stage: Stage; challenge: string; deadline: number | null; draft: Submission }
  | { phase: "resolved"; result: StageResult }
  | { phase: "visual"; stage: Stage; request: VisualRequest }
  | { phase: "complete"; outcome: "succeeded" | "failed" | "abandoned" }
));
export type RunAction =
  | { type: "start"; mode: Mode }
  | { type: "choose"; challenge: string }
  | { type: "draft"; challenge: string; submission: Submission }
  | { type: "lock"; challenge: string }
  | { type: "answer"; challenge: string; option: string }
  | { type: "visualDone"; id: string }
  | { type: "beginSummit" | "tick" | "continue" | "present" };
export type RunEvent =
  | { type: "runStarted" | "runFailed" | "runSucceeded" }
  | { type: "stageStarted"; stage: Stage }
  | { type: "stageResolved"; result: StageResult }
  | { type: "altitudeChanged"; from: number; to: number }
  | { type: "traversalRequested" | "revealRequested" | "traversalCompleted" | "revealCompleted"; request: VisualRequest };

export const initialRun: RunState = { phase: "intro" };
const context = ({ mode, startedAt, expiresAt, altitude, results }: Context): Context =>
  ({ mode, startedAt, expiresAt, altitude, results });
const emptyDraft = (stage: Stage): Submission => stage === "impossible" ? { kind: stage, option: null }
  : stage === "recall" ? { kind: stage, guesses: [] } : { kind: stage, statements: [] };
const submitted = (draft: Submission) => draft.kind === "impossible" ? draft.option === null ? [] : [draft.option]
  : draft.kind === "recall" ? draft.guesses : draft.statements;

export function createRunEngine(mountain: PlayableMountain, rules: Rules | BaseCampRules, validate: Validator) {
  const get = (stage: Stage, id: string) => challenges(mountain, stage).find((item) => item.id === id);
  const immediateBase = rules.base.interaction === "immediate";
  const durationFor = (mode: Mode, stage: Stage) => {
    const timing = rules.timeMs[mode];
    return stage === "impossible" ? timing.impossible : "recall" in timing ? timing[stage] : null;
  };
  const clampAltitude = (height: number, floor = rules.altitude.minimum) =>
    Math.max(floor, Math.min(traversalWorld.maximum, rules.altitude.maximum, height));
  const minimumFor = (reward: AltitudeRule | null, start: number) =>
    reward?.floor === "stageStart" ? start : rules.altitude.minimum;
  const attemptDeadline = (mode: Mode, at: number) => {
    const duration = rules.attempt.durationMs[mode];
    return duration === null ? null : at + duration;
  };
  type Active = Extract<RunState, { phase: "active" }>;

  function validDraft(question: Challenge, draft: Submission) {
    if (question.kind === "impossible") return draft.kind === question.kind &&
      (draft.option === null || question.options.some(({ id }) => id === draft.option));
    if (question.kind === "finalFive") return rules.summit && draft.kind === question.kind && draft.statements.length <= rules.summit.cap &&
      new Set(draft.statements).size === draft.statements.length &&
      draft.statements.every((value) => question.statements.some(({ id }) => id === value));
    return rules.ridge && draft.kind === question.kind && draft.guesses.length <= rules.ridge.cap &&
      draft.guesses.every((guess) => guess.length <= 150 && normaliseAnswer(guess).length > 0) &&
      new Set(draft.guesses.map(normaliseAnswer)).size === draft.guesses.length;
  }

  function resolve(active: Active, at: number, timedOut: boolean, events: RunEvent[]): RunState {
    const values = submitted(active.draft);
    const entries = active.stage === "impossible" && timedOut ? [] : validate(get(active.stage, active.challenge)!, values);
    const correct = entries.filter((entry) => entry.classification === "correct").length;
    const wrong = entries.filter((entry) => entry.classification === "incorrect").length;
    const stage = active.stage;
    const from = active.altitude;
    const altitudeRules = "ridge" in rules.altitude ? rules.altitude : undefined;
    const reward = stage === "recall" ? altitudeRules?.ridge : stage === "finalFive" ? altitudeRules?.summit : null;
    let delta = 0, score: number | null = null, passed = false, ropeSeconds = 0;
    if (stage === "impossible") {
      const plausible = entries[0]?.classification === "plausibleWrong";
      passed = correct > 0 || (plausible && rules.base.plausiblePass);
      if ("correctScore" in rules.base && rules.base.correctScore !== undefined)
        score = correct ? rules.base.correctScore : plausible ? rules.base.plausibleScore ?? 0 : 0;
      delta = correct ? rules.base.correctAltitude : plausible && passed ? rules.base.plausibleAltitude : 0;
    } else if (stage === "recall" && rules.ridge) {
      score = Math.max(0, correct - wrong * rules.ridge.penalty);
      passed = score >= rules.ridge.passNet;
      if (passed && !timedOut && active.deadline !== null)
        ropeSeconds = Math.min(rules.ridge.ropeSeconds[active.mode], Math.floor((remainingMs(active.deadline, at) ?? 0) / 1000));
    } else if (stage === "finalFive" && rules.summit) {
      score = Math.max(0, correct - wrong * rules.summit.penalty);
      passed = score >= rules.summit.passNet;
    }
    const to = clampAltitude(from + (reward ? correct * reward.gain - wrong * reward.loss : delta), minimumFor(reward ?? null, from));
    const result = { stage, challenge: active.challenge, entries, submission: active.draft, score, passed, timedOut, lockedAt: at, ropeSeconds, from, to };
    events.push({ type: "stageResolved", result });
    if (from !== to) events.push({ type: "altitudeChanged", from, to });
    if (immediateBase && stage === "impossible" && !passed) {
      events.push({ type: "runFailed" });
      return { ...context(active), altitude: to, results: [...active.results, result], phase: "complete", outcome: "failed" };
    }
    return { ...context(active), altitude: to, results: [...active.results, result], phase: "resolved", result };
  }

  function visualSteps(result: StageResult): VisualRequest["steps"] {
    if (result.stage !== "recall" || !("ridge" in rules.altitude)) return [{ delta: result.to - result.from }];
    const reward = rules.altitude.ridge;
    let raw = result.from;
    let position = raw;
    return result.entries.flatMap(({ classification }) => {
      if (classification !== "correct" && classification !== "incorrect") return [];
      raw += classification === "correct" ? reward.gain : -reward.loss;
      const next = clampAltitude(raw, minimumFor(reward, result.from));
      const delta = next - position;
      position = next;
      return [{ delta, outcome: classification }];
    });
  }

  return {
    mountain, rules, get,
    dispatch(previous: RunState, action: RunAction, now: number): { state: RunState; events: readonly RunEvent[] } {
      let state = previous;
      const events: RunEvent[] = [];
      if (!Number.isSafeInteger(now) || now < 0 || (state.phase !== "intro" && now < state.startedAt))
        return { state, events };

      // Reconcile elapsed deadlines before accepting an input or lock at the same timestamp.
      let due = state.phase === "intro" || state.phase === "complete" ? null : state.expiresAt;
      const presentingBase = immediateBase && state.phase === "countdown" && state.stage === "impossible";
      if (state.phase === "countdown" && now >= state.opensAt && (due === null || state.opensAt < due) &&
        (!presentingBase || action.type === "present")) {
        const opensAt = presentingBase ? now : state.opensAt;
        const duration = durationFor(state.mode, state.stage);
        const rope = state.stage === "finalFive" ? state.results.find((r) => r.stage === "recall")?.ropeSeconds ?? 0 : 0;
        if (due === null && duration !== null && rules.attempt.starts === "firstTimedChallenge")
          due = attemptDeadline(state.mode, opensAt);
        state = { ...context(state), expiresAt: due, phase: "active", stage: state.stage, challenge: state.challenge,
          deadline: duration === null ? null : opensAt + duration + rope * 1000, draft: emptyDraft(state.stage) };
        events.push({ type: "stageStarted", stage: state.stage });
      }
      if (state.phase === "active" && expired(state.deadline, now) && (due === null || state.deadline! <= due))
        state = resolve(state, state.deadline!, true, events);
      const settled = state.phase === "resolved" && (state.result.stage === "finalFive" || !state.result.passed);
      const terminalVisual = state.phase === "visual" && (state.request.kind === "reveal" || !state.results.at(-1)?.passed);
      if (state.phase !== "intro" && state.phase !== "complete" && !settled &&
        !terminalVisual && expired(due, now)) {
        state = { ...context(state), phase: "complete", outcome: "abandoned" };
        events.push({ type: "runFailed" });
        return { state, events };
      }

      if (state.phase === "intro" && action.type === "start" &&
        (action.mode === "standard" || action.mode === "extended" || action.mode === "untimed") &&
        // Legacy immediate Base rejects untimed starts (no timed presentation);
        // rules that give the untimed identifier real durations (the universal
        // production mode) may start with it and behave identically.
        (!immediateBase || action.mode !== "untimed" || rules.timeMs[action.mode].impossible !== null)) {
        state = { phase: "category", stage: "impossible", mode: action.mode, startedAt: now,
          expiresAt: rules.attempt.starts === "run" ? attemptDeadline(action.mode, now) : null,
          altitude: clampAltitude(rules.altitude.start), results: [] };
        events.push({ type: "runStarted" });
      } else if (state.phase === "category" && action.type === "choose" && get(state.stage, action.challenge)) {
        state = { ...context(state), phase: "countdown", stage: state.stage, challenge: action.challenge, opensAt: now + rules.countdownMs };
      } else if (state.phase === "summitIntro" && action.type === "beginSummit" && "finalFive" in mountain.stages) {
        state = { ...context(state), phase: "countdown", stage: "finalFive", challenge: mountain.stages.finalFive.id, opensAt: now + rules.countdownMs };
      } else if (immediateBase && state.phase === "active" && state.stage === "impossible" && action.type === "answer" &&
        state.challenge === action.challenge) {
        const draft = { kind: "impossible", option: action.option } as const;
        if (validDraft(get(state.stage, state.challenge)!, draft)) state = resolve({ ...state, draft }, now, false, events);
      } else if (state.phase === "active" && (state.stage !== "impossible" || !immediateBase) &&
        action.type === "draft" && state.challenge === action.challenge &&
        validDraft(get(state.stage, state.challenge)!, action.submission)) {
        if (JSON.stringify(submitted(action.submission)) !== JSON.stringify(submitted(state.draft))) {
          const values = submitted(action.submission);
          state = { ...state, draft: state.stage === "impossible" ? { kind: "impossible", option: values[0] ?? null }
            : state.stage === "recall" ? { kind: "recall", guesses: [...values] } : { kind: "finalFive", statements: [...values] } };
        }
      } else if (state.phase === "active" && (state.stage !== "impossible" || !immediateBase) &&
        action.type === "lock" && state.challenge === action.challenge &&
        (state.stage === "recall" || submitted(state.draft).length > 0)) {
        state = resolve(state, now, false, events);
      } else if (previous.phase === "resolved" && state.phase === "resolved" && action.type === "continue") {
        const { result } = state;
        const steps = visualSteps(result);
        if (result.passed || steps.some(({ delta }) => delta !== 0)) {
          const kind = result.stage === "finalFive" ? "reveal" : "traversal";
          const request = { id: `${mountain.id}/${mountain.version}/${result.stage}`, kind, from: result.from, to: result.to, steps } as const;
          state = { ...context(state), phase: "visual", stage: result.stage, request };
          events.push({ type: kind === "reveal" ? "revealRequested" : "traversalRequested", request });
        } else {
          state = { ...context(state), phase: "complete", outcome: "failed" };
          events.push({ type: "runFailed" });
        }
      } else if (state.phase === "visual" && action.type === "visualDone" && action.id === state.request.id) {
        const { request, stage } = state;
        events.push({ type: request.kind === "reveal" ? "revealCompleted" : "traversalCompleted", request });
        const last = state.results.at(-1)!;
        if (stage === "finalFive" || !last.passed) {
          state = { ...context(state), phase: "complete", outcome: last.passed ? "succeeded" : "failed" };
          events.push({ type: last.passed ? "runSucceeded" : "runFailed" });
        } else if (stage === "impossible") state = { ...context(state), phase: "category", stage: "recall" };
        else state = { ...context(state), phase: "summitIntro" };
      }
      return { state, events };
    },
  };
}

export type RunEngine = ReturnType<typeof createRunEngine>;
