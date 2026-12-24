"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { BaseCampMountain, DailyMountain } from "../game/daily";
import { baseCampEngine } from "../game/base-camp";
import { productionEngine } from "../game/production-rules";
import { restoreRun, runKey, type SavedRun } from "../game/storage";
import type { RunEngine } from "../game/run";
import { BaseCampGame } from "./base-camp-game";
import { DailyGame } from "./daily-game";
import { DailyMountainScene } from "./daily-mountain-scene";
import { ScenePanel } from "./daily-shell";

export type OfficialMountainPayload = { mountain: DailyMountain; current: boolean };
export type OfficialSelection =
  | { kind: "production"; mountain: DailyMountain; resumed: boolean }
  | { kind: "legacy"; mountain: BaseCampMountain; resumed: boolean }
  | { kind: "unavailable" };

type Candidate =
  | { kind: "production"; mountain: DailyMountain; engine: RunEngine; current: boolean }
  | { kind: "legacy"; mountain: BaseCampMountain; engine: RunEngine; current: boolean };

type DateEvaluation =
  | { exists: false }
  | { exists: true; compatible: false; candidates: Candidate[] }
  | { exists: true; compatible: true; candidate: Candidate; started: boolean; phase: string };

function previewPhase(engine: RunEngine, restored: SavedRun, nowMs: number): string {
  return engine.dispatch(restored.state, { type: "tick" }, nowMs).state.phase;
}

function evaluateDate(candidates: Candidate[], readRaw: (key: string) => string | null, nowMs: number): DateEvaluation {
  if (candidates.length === 0) return { exists: false };
  const raw = readRaw(runKey(candidates[0].engine));
  if (raw === null) return { exists: false };
  for (const candidate of candidates) {
    const restored = restoreRun(raw, candidate.engine);
    if (restored) return {
      exists: true, compatible: true, candidate,
      started: restored.journal.entries.length > 0,
      phase: previewPhase(candidate.engine, restored, nowMs),
    };
  }
  return { exists: true, compatible: false, candidates };
}

/**
 * Bounded recovery selection (D06): a still-valid previous-day run (started
 * and not terminally complete after engine tick reconciliation) wins first;
 * otherwise an existing today run (either ruleset, its pinned version);
 * otherwise today's current released edition. An incompatible today journal
 * selects today's production engine so the existing incompatible panel
 * surfaces instead of silently spawning a fresh attempt on the same key.
 */
export function selectOfficialEntry(input: {
  today: readonly OfficialMountainPayload[];
  yesterday: readonly OfficialMountainPayload[];
  legacyToday: BaseCampMountain;
  legacyYesterday: BaseCampMountain;
}, readRaw: (key: string) => string | null, nowMs: number): OfficialSelection {
  const evaluate = (payloads: readonly OfficialMountainPayload[], legacy: BaseCampMountain): DateEvaluation => {
    const candidates: Candidate[] = [
      ...payloads.map(({ mountain, current }) => ({
        kind: "production" as const, mountain, engine: productionEngine(mountain), current,
      })),
      { kind: "legacy" as const, mountain: legacy, engine: baseCampEngine(legacy), current: true },
    ];
    return evaluateDate(candidates, readRaw, nowMs);
  };
  const toSelection = (evaluation: Extract<DateEvaluation, { compatible: true }>): OfficialSelection =>
    evaluation.candidate.kind === "production"
      ? { kind: "production", mountain: evaluation.candidate.mountain, resumed: evaluation.started }
      : { kind: "legacy", mountain: evaluation.candidate.mountain, resumed: evaluation.started };

  const yesterday = evaluate(input.yesterday, input.legacyYesterday);
  if (yesterday.exists && yesterday.compatible && yesterday.started && yesterday.phase !== "complete")
    return toSelection(yesterday);

  const today = evaluate(input.today, input.legacyToday);
  if (today.exists) {
    if (today.compatible) return toSelection(today);
    const production = today.candidates.find((c) => c.kind === "production");
    if (production?.kind === "production")
      return { kind: "production", mountain: production.mountain, resumed: false };
    return { kind: "legacy", mountain: input.legacyToday, resumed: false };
  }
  // Fresh attempts require an explicitly current edition. Historical
  // versions are selected only above, when a compatible pinned journal
  // exists for them; the last historical version is never a fallback.
  const current = input.today.find((p) => p.current);
  if (current) return { kind: "production", mountain: current.mountain, resumed: false };
  return { kind: "unavailable" };
}

function selectedPreviewIdleTerminal(
  selection: Exclude<OfficialSelection, { kind: "unavailable" }>,
  readRaw: (key: string) => string | null,
  nowMs: number,
): boolean {
  return eligiblePreview(selection, readRaw, nowMs);
}

function eligiblePreview(
  selection: Exclude<OfficialSelection, { kind: "unavailable" }>,
  readRaw: (key: string) => string | null,
  nowMs: number,
): boolean {
  const engine = selection.kind === "production" ? productionEngine(selection.mountain) : baseCampEngine(selection.mountain);
  const raw = readRaw(runKey(engine));
  if (raw === null) return true;
  const restored = restoreRun(raw, engine);
  if (!restored) return false;
  if (restored.journal.entries.length === 0) return true;
  return previewPhase(engine, restored, nowMs) === "complete";
}

/**
 * Start-boundary guard for an idle previous-day edition (F01-A): once the
 * estimated server date has moved forward past the selected edition's
 * date, a not-yet-started attempt may not be started on that edition; the
 * caller must re-snapshot today's authoritative edition instead. Already
 * started attempts keep their original edition/deadlines. Storage that
 * throws or an incompatible journal fails closed (false) in the forward
 * direction; same-day and backward-clock cases never read storage.
 */
export function canStartAttempt(
  selection: OfficialSelection | null,
  readRaw: (key: string) => string | null,
  nowMs: number,
): boolean {
  if (!selection || selection.kind === "unavailable") return false;
  const estimatedDay = new Date(nowMs).toISOString().slice(0, 10);
  if (estimatedDay <= selection.mountain.date) return true;
  try {
    const engine = selection.kind === "production" ? productionEngine(selection.mountain) : baseCampEngine(selection.mountain);
    const raw = readRaw(runKey(engine));
    if (raw === null) return false;
    const restored = restoreRun(raw, engine);
    return !!restored && restored.journal.entries.length > 0;
  } catch {
    return false;
  }
}

/**
 * Single eligibility predicate used both to show the switch action and to
 * revalidate it at click time (F02): the estimated server date must have
 * moved past the selected edition's date, and the selected attempt must
 * currently be idle (never started) or terminally complete under engine
 * preview. Active and incompatible attempts are never eligible. An
 * unavailable selection has no attempt to abandon, so a reload to
 * re-snapshot the server date is always eligible.
 */
export function eligibleToSwitch(
  selection: OfficialSelection,
  readRaw: (key: string) => string | null,
  nowMs: number,
): boolean {
  if (selection.kind === "unavailable") return true;
  const estimatedDay = new Date(nowMs).toISOString().slice(0, 10);
  // Forward UTC progression only: same-day and backward clock adjustments
  // are never interpreted as a new publication day.
  if (estimatedDay <= selection.mountain.date) return false;
  try {
    return selectedPreviewIdleTerminal(selection, readRaw, nowMs);
  } catch {
    return false;
  }
}

export function OfficialDailyEntry(props: {
  today: OfficialMountainPayload[];
  yesterday: OfficialMountainPayload[];
  legacyToday: BaseCampMountain;
  legacyYesterday: BaseCampMountain;
  serverNow: string;
}) {
  const [selection, setSelection] = useState<OfficialSelection | null>(null);
  const [failed, setFailed] = useState(false);
  const [showSwitch, setShowSwitch] = useState(false);
  const offsetRef = useRef<number | null>(null);
  const selectionRef = useRef<OfficialSelection | null>(null);

  useLayoutEffect(() => {
    if (offsetRef.current === null) offsetRef.current = Date.parse(props.serverNow) - Date.now();
    try {
      const readRaw = (key: string) => localStorage.getItem(key);
      const chosen = selectOfficialEntry(props, readRaw, Date.now() + offsetRef.current);
      selectionRef.current = chosen;
      setSelection(chosen);
    } catch {
      setFailed(true);
    }
    // Selection is a one-time client decision against the server snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Continuous rollover detection (F01): a midnight-boundary timer plus a
  // 10s poll and visibility/pageshow checks all re-evaluate eligibility
  // through the engine preview. This covers a continuously visible tab, an
  // active attempt crossing midnight (never switched), an attempt becoming
  // terminal after midnight with no visibility event (next poll sees the
  // completed preview), and an unavailable page left open (its panel gains
  // the switch action once the estimated server date moves).
  useEffect(() => {
    let timeout: number | undefined;
    const check = () => {
      const chosen = selectionRef.current;
      if (!chosen || offsetRef.current === null) return;
      const nowMs = Date.now() + offsetRef.current;
      if (chosen.kind === "unavailable") {
        // Bidirectional: derived from forward progression past the server
        // snapshot date only, so it also clears if eligibility recedes.
        setShowSwitch(new Date(nowMs).toISOString().slice(0, 10) > props.serverNow.slice(0, 10));
        return;
      }
      setShowSwitch(eligibleToSwitch(chosen, (key) => localStorage.getItem(key), nowMs));
    };
    const scheduleMidnight = () => {
      if (offsetRef.current === null) return;
      const est = new Date(Date.now() + offsetRef.current);
      const nextMidnight = Date.UTC(est.getUTCFullYear(), est.getUTCMonth(), est.getUTCDate() + 1);
      const delay = Math.min(Math.max(nextMidnight - est.getTime() + 250, 250), 60_000);
      timeout = window.setTimeout(() => { check(); scheduleMidnight(); }, delay);
    };
    const interval = window.setInterval(check, 10_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    check();
    scheduleMidnight();
    return () => {
      window.clearInterval(interval);
      if (timeout !== undefined) window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
    // serverNow is the mount-time snapshot by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection]);

  // F02: revalidate at click time. A stale banner (conflicting tab started
  // or revived an attempt, clock moved back, journal became incompatible)
  // hides itself instead of reloading and abandoning the attempt.
  const handleSwitch = () => {
    const chosen = selectionRef.current;
    if (!chosen || offsetRef.current === null) return;
    const nowMs = Date.now() + offsetRef.current;
    if (!eligibleToSwitch(chosen, (key) => localStorage.getItem(key), nowMs)) {
      setShowSwitch(false);
      return;
    }
    window.location.reload();
  };

  // Start-boundary enforcement (F01-A): evaluated synchronously inside the
  // game's Begin handler, so an idle previous-day edition cannot be started
  // even inside the window before the next rollover poll. A block reloads
  // to a fresh authoritative server snapshot (today's edition selection).
  const startGuard = () => canStartAttempt(
    selectionRef.current,
    (key) => localStorage.getItem(key),
    Date.now() + (offsetRef.current ?? 0),
  );
  const onStartBlocked = () => { window.location.reload(); };

  const production = selection?.kind === "production" ? selection.mountain : undefined;
  const engine = useMemo(() => production ? productionEngine(production) : undefined, [production]);

  if (failed) return <ScenePanel stage="impossible" title="Saved attempt unavailable">
    <p>Your saved attempt could not be read. Retry to check again.</p>
    <button className="daily-primary" type="button" onClick={() => window.location.reload()}>Retry</button>
  </ScenePanel>;
  if (!selection) return <ScenePanel stage="impossible" title="Loading your expedition">
    <p>Checking today’s Mountain…</p>
  </ScenePanel>;
  if (selection.kind === "unavailable") return <main className="lab daily-game resting">
    <DailyMountainScene daily={props.legacyToday} altitude={0} entry succeeded={false} onDone={() => {}} />
    <ScenePanel stage="impossible" title="Today’s Mountain is resting">
    <p>Today’s expedition is temporarily unavailable. Please check back soon.</p>
    <button className="daily-primary" type="button" onClick={handleSwitch}>{showSwitch ? "Switch to today" : "Check again"}</button>
    </ScenePanel>
  </main>;

  const switchPanel = showSwitch ? <ScenePanel stage="impossible" title="A new day">
    <p>A new Mountain is available for today.</p>
    <button className="daily-primary" type="button" onClick={handleSwitch}>Switch to today</button>
  </ScenePanel> : null;
  if (selection.kind === "production" && engine) return <>
    <DailyGame key={`${selection.mountain.id}@${selection.mountain.version}`} engine={engine}
      startGuard={startGuard} onStartBlocked={onStartBlocked} />
    {switchPanel}
  </>;
  return <>
    <BaseCampGame key={`${selection.mountain.id}@${selection.mountain.version}`}
      mountain={selection.mountain as BaseCampMountain} startGuard={startGuard} onStartBlocked={onStartBlocked} />
    {switchPanel}
  </>;
}
