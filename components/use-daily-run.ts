"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RunAction, RunEngine, Submission } from "../game/run";
import { normaliseAnswer } from "../game/daily";
import { applyRun, emptyRun, freshRevision, freshRowId, migrateRunForEngine, needsMigration, noteRunObserved, restoreRun, runKey, runWasObserved, writeRun,
  type RidgeRow, type SavedRun } from "../game/storage";
import { deadlineClock } from "../game/timer";

export type OperationOutcome = "accepted" | "unchanged" | "conflict" | "expired" | "unavailable";

export type DraftOperation =
  | { kind: "addGuess"; guess: string; rowId?: string; rowRev?: string; nextDraftRev?: string; operationId?: string }
  | { kind: "removeGuess"; id: string; from: string; rev?: string; nextDraftRev?: string; operationId?: string }
  | { kind: "editGuess"; id: string; from: string; to: string; rev?: string; nextRev?: string; nextDraftRev?: string; operationId?: string }
  | { kind: "toggleStatement"; id: string; selected?: boolean; draftRev?: string; nextDraftRev?: string; operationId?: string }
  | { kind: "setStatement"; id: string; selected: boolean; draftRev?: string; nextDraftRev?: string; operationId?: string }
  | { kind: "chooseOption"; option: string; draftRev?: string; nextDraftRev?: string; operationId?: string };
type DailyRunAction = RunAction
  | { type: "draftOp"; challenge: string; operation: DraftOperation }
  | { type: "lockChecked"; challenge: string; expected: Submission; rows?: readonly RidgeRow[]; draftRev?: string }
  | { type: "chooseAndLock"; challenge: string; option: string; draftRev?: string; nextDraftRev?: string };

const sameSubmission = (a: Submission, b: Submission) => JSON.stringify(a) === JSON.stringify(b);
const rowIdOf = (operation: DraftOperation) =>
  operation.kind === "editGuess" || operation.kind === "removeGuess" ? operation.id : undefined;

function composeDraftOperation(draft: Submission, operation: DraftOperation, cap: number,
  rows: readonly RidgeRow[], currentDraftRev?: string): { submission: Submission; rows: RidgeRow[]; nextDraftRev: string } | null {
  if (operation.kind === "addGuess" && draft.kind === "recall") {
    const { guess } = operation;
    if (!guess || guess.length > 150 || !normaliseAnswer(guess) || draft.guesses.length >= cap
      || draft.guesses.some((existing) => normaliseAnswer(existing) === normaliseAnswer(guess))) return null;
    return { submission: { kind: "recall", guesses: [...draft.guesses, guess] },
      rows: [...rows, { id: operation.rowId ?? freshRowId(), value: guess, rev: operation.rowRev ?? freshRevision() }],
      nextDraftRev: operation.nextDraftRev ?? freshRevision() };
  }
  if (operation.kind === "removeGuess" && draft.kind === "recall") {
    const index = rows.findIndex((row) => row.id === operation.id);
    if (index < 0 || !operation.rev || operation.rev !== rows[index].rev || rows[index].value !== operation.from) return null;
    return { submission: { kind: "recall", guesses: draft.guesses.filter((_, i) => i !== index) },
      rows: rows.filter((_, i) => i !== index),
      nextDraftRev: operation.nextDraftRev ?? freshRevision() };
  }
  if (operation.kind === "editGuess" && draft.kind === "recall") {
    const index = rows.findIndex((row) => row.id === operation.id);
    const { to } = operation;
    if (index < 0 || !operation.rev || operation.rev !== rows[index].rev || rows[index].value !== operation.from
      || !to || to.length > 150 || !normaliseAnswer(to)
      || draft.guesses.some((existing, other) => other !== index
        && normaliseAnswer(existing) === normaliseAnswer(to))) return null;
    return { submission: { kind: "recall", guesses: draft.guesses.map((guess, i) => i === index ? to : guess) },
      rows: rows.map((row, i) => i === index ? { ...row, value: to, rev: operation.nextRev ?? freshRevision() } : row),
      nextDraftRev: operation.nextDraftRev ?? freshRevision() };
  }
  if ((operation.kind === "toggleStatement" || operation.kind === "setStatement") && draft.kind === "finalFive") {
    if (!currentDraftRev || operation.draftRev !== currentDraftRev) return null;
    const selected = operation.selected ?? !draft.statements.includes(operation.id);
    if (selected === draft.statements.includes(operation.id))
      return { submission: draft, rows: [], nextDraftRev: operation.nextDraftRev ?? freshRevision() };
    if (selected && draft.statements.length >= cap) return null;
    return { submission: { kind: "finalFive", statements: selected
        ? [...draft.statements, operation.id] : draft.statements.filter((id) => id !== operation.id) },
      rows: [], nextDraftRev: operation.nextDraftRev ?? freshRevision() };
  }
  if (operation.kind === "chooseOption" && draft.kind === "impossible") {
    if (currentDraftRev !== undefined && operation.draftRev !== currentDraftRev) return null;
    return { submission: { kind: "impossible", option: operation.option }, rows: [],
      nextDraftRev: operation.nextDraftRev ?? freshRevision() };
  }
  return null;
}

// Chain a newly captured intention against same-tab intentions still queued
// ahead of it, but only when the new observation explicitly targets a link
// in that pending chain: its expected value must name the visible value or
// the intended result of some queued same-row edit, and its revision (when
// captured) must be one of that chain's revisions. An unrelated stale
// observation is left untouched so the transaction declines it instead of
// silently rebasing it onto the predecessor's intended result. Anything
// targeting a row a pending predecessor removes is blocked, and Summit
// input follows the predecessor's intended selection and draft revision.
// Successor revisions and the operation ID are preallocated here
// (synchronously, at capture time) so a dependent can be rejected if its
// predecessor fails.
export function chainDraftOperation(pending: readonly DraftOperation[], operation: DraftOperation) {
  const result = { ...operation } as DraftOperation & {
    id?: string; rowId?: string; rowRev?: string; rev?: string; nextRev?: string;
    selected?: boolean; draftRev?: string; nextDraftRev?: string; operationId?: string;
  };
  result.operationId ??= freshRevision();
  let blocked = false, dependsOn: string | undefined;
  if (operation.kind === "editGuess" || operation.kind === "removeGuess") {
    const sameRow = pending.filter((candidate) => rowIdOf(candidate) === operation.id);
    const candidate = sameRow.at(-1);
    if (candidate) {
      dependsOn = candidate.operationId;
      if (candidate.kind === "removeGuess") blocked = true;
      else if (candidate.kind === "editGuess") {
        const chainRevs = new Set<string>();
        for (const queued of sameRow) {
          if (queued.kind !== "editGuess") continue;
          if (queued.rev) chainRevs.add(queued.rev);
          if (queued.nextRev) chainRevs.add(queued.nextRev);
        }
        const revMatches = operation.rev === undefined || chainRevs.has(operation.rev);
        const targets = sameRow.some((queued) => queued.kind === "editGuess" &&
          (operation.from === queued.from || operation.from === queued.to));
        if (revMatches && targets) {
          const chained = result as Extract<DraftOperation, { kind: "editGuess" | "removeGuess" }>;
          chained.from = candidate.to;
          if (candidate.nextRev) chained.rev = candidate.nextRev;
        }
      }
    }
    if (result.kind === "editGuess") result.nextRev ??= freshRevision();
    result.nextDraftRev ??= freshRevision();
  } else if (operation.kind === "addGuess") {
    result.rowId ??= freshRowId();
    result.rowRev ??= freshRevision();
    result.nextDraftRev ??= freshRevision();
  } else if (operation.kind === "toggleStatement" || operation.kind === "setStatement") {
    for (let i = pending.length - 1; i >= 0; i--) {
      const candidate = pending[i];
      if (candidate.kind !== "toggleStatement" && candidate.kind !== "setStatement") continue;
      dependsOn = candidate.operationId;
      if (candidate.nextDraftRev) result.draftRev = candidate.nextDraftRev;
      if (result.kind === "toggleStatement" && candidate.id === result.id && candidate.selected !== undefined)
        result.selected = !candidate.selected;
      break;
    }
    result.nextDraftRev ??= freshRevision();
  } else if (operation.kind === "chooseOption") {
    for (let i = pending.length - 1; i >= 0; i--) {
      const candidate = pending[i];
      if (candidate.kind !== "chooseOption") continue;
      dependsOn = candidate.operationId;
      if (candidate.nextDraftRev) result.draftRev = candidate.nextDraftRev;
      break;
    }
    result.nextDraftRev ??= freshRevision();
  }
  return { operation: result, blocked, dependsOn };
}

function currentRidgeRows(saved: SavedRun): readonly RidgeRow[] | undefined {
  const { state, journal } = saved;
  if (state.phase !== "active" || state.stage !== "recall" || journal.schema !== 3 ||
    !journal.ridge || journal.ridge.challenge !== state.challenge || !journal.draftRev) return undefined;
  const draft = state.draft;
  if (draft.kind !== "recall") return undefined;
  const rows = journal.ridge.rows;
  return rows.length === draft.guesses.length &&
    rows.every((row, i) => row.value === draft.guesses[i] && row.id && row.rev) &&
    new Set(rows.map((row) => row.id)).size === rows.length &&
    new Set(rows.map((row) => row.rev)).size === rows.length
    ? rows : undefined;
}

type RunStorage = { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void };
export type TransactResult = {
  saved: SavedRun; staged: SavedRun; declined: boolean; incompatible: boolean;
  memory: boolean; missing: boolean; outcome: OperationOutcome;
};

const expiredTransition = (before: SavedRun, after: SavedRun) => {
  if (after === before) return false;
  const from = before.state, to = after.state;
  if (from.phase === "active" && to.phase !== "active") return true;
  return to.phase === "complete" && to.outcome === "abandoned" && from.phase !== "complete" && from.phase !== "intro";
};

// Read, migrate if needed, reconcile deadlines, modify and write under the
// caller's run lock. Migration and reconciliation are staged in memory with
// the requested action and published in one successful write before the
// result is adopted; a failed write leaves the durable bytes unchanged and
// reports `unavailable` with the staged record in `staged` (adopted only by
// explicitly labelled memory-only play). Corrupt or removed durable records
// are never overwritten or resurrected here.
export function transactRun(engine: RunEngine, storage: RunStorage | null,
  baseSaved: ReturnType<typeof emptyRun>, input: DailyRunAction, at: number): TransactResult {
  const key = runKey(engine);
  let memory = storage === null, durableFailure = false, rawMissing = false;
  let working = baseSaved;
  if (storage) {
    try {
      const raw = storage.getItem(key);
      if (raw === null) {
        rawMissing = true;
        if (baseSaved.journal.entries.length > 0 && runWasObserved(storage, key))
          return { saved: baseSaved, staged: baseSaved, declined: true, incompatible: false,
            memory: false, missing: true, outcome: "unavailable" };
        // Never-seen store: seed from the caller's base on first write.
        working = baseSaved.journal.entries.length > 0 ? baseSaved : emptyRun(engine);
      } else {
        const stored = restoreRun(raw, engine);
        if (!stored)
          return { saved: baseSaved, staged: baseSaved, declined: true, incompatible: true,
            memory: false, missing: false, outcome: "unavailable" };
        noteRunObserved(storage, key);
        working = stored;
      }
    } catch { memory = true; durableFailure = true; }
  }
  const stagedBase = needsMigration(working) ? migrateRunForEngine(engine, working) : working;
  const reconciled = applyRun(engine, stagedBase, { type: "tick" }, at).saved;
  const expired = expiredTransition(stagedBase, reconciled);
  let outcome: OperationOutcome = "unchanged";
  let finalSaved: SavedRun = reconciled;

  if (input.type === "draftOp") {
    const state = reconciled.state;
    if (expired) outcome = "expired";
    else if (state.phase !== "active" || state.challenge !== input.challenge) outcome = "conflict";
    else {
      const cap = state.stage === "recall" ? engine.rules.ridge?.cap ?? 0
        : state.stage === "finalFive" ? engine.rules.summit?.cap ?? 0 : 0;
      const rows = state.draft.kind === "recall" ? currentRidgeRows(reconciled) : [];
      const composed = state.draft.kind === "recall" && !rows ? null
        : composeDraftOperation(state.draft, input.operation, cap, rows ?? [], reconciled.journal.draftRev);
      if (!composed) outcome = "conflict";
      else if (sameSubmission(state.draft, composed.submission)) outcome = "unchanged";
      else {
        const effective = Object.assign(
          { type: "draft" as const, challenge: input.challenge, submission: composed.submission },
          state.draft.kind === "recall"
            ? { rowIds: composed.rows.map((row) => row.id), rowRevs: composed.rows.map((row) => row.rev) } : {},
          { nextDraftRev: composed.nextDraftRev }) as RunAction;
        const next = applyRun(engine, reconciled, effective, at).saved;
        if (next.state === state) outcome = "conflict";
        else { outcome = "accepted"; finalSaved = next; }
      }
    }
  } else if (input.type === "lockChecked") {
    const state = reconciled.state;
    if (expired) outcome = "expired";
    else if (state.phase !== "active" || state.challenge !== input.challenge) outcome = "conflict";
    else {
      let snapshotOk = !!reconciled.journal.draftRev && input.draftRev === reconciled.journal.draftRev &&
        sameSubmission(state.draft, input.expected);
      if (snapshotOk && state.stage === "recall") {
        const rows = currentRidgeRows(reconciled);
        snapshotOk = !!rows && !!input.rows && input.rows.length === rows.length &&
          input.rows.every((row, i) => row.id === rows[i].id && row.value === rows[i].value && row.rev === rows[i].rev);
      } else if (snapshotOk && input.rows !== undefined) snapshotOk = false;
      if (!snapshotOk) outcome = "conflict";
      else {
        const next = applyRun(engine, reconciled, { type: "lock", challenge: input.challenge }, at).saved;
        if (next.state === state) outcome = "unchanged";
        else { outcome = "accepted"; finalSaved = next; }
      }
    }
  } else if (input.type === "chooseAndLock") {
    const state = reconciled.state;
    if (expired) outcome = "expired";
    else if (state.phase !== "active" || state.challenge !== input.challenge ||
      !reconciled.journal.draftRev || input.draftRev !== reconciled.journal.draftRev ||
      state.draft.kind !== "impossible") outcome = "conflict";
    else {
      const drafted = state.draft.option === input.option ? reconciled
        : applyRun(engine, reconciled, { type: "draft", challenge: input.challenge,
            submission: { kind: "impossible", option: input.option },
            nextDraftRev: input.nextDraftRev ?? freshRevision() } as RunAction, at).saved;
      if (drafted.state.phase !== "active" || drafted.state.challenge !== input.challenge) outcome = "conflict";
      else {
        const next = applyRun(engine, drafted, { type: "lock", challenge: input.challenge }, at).saved;
        if (next.state === drafted.state || next.state.phase === "active") outcome = "conflict";
        else { outcome = "accepted"; finalSaved = next; }
      }
    }
  } else if (input.type === "answer") {
    const state = reconciled.state;
    if (expired) outcome = "expired";
    else {
      const next = applyRun(engine, reconciled, input, at).saved;
      if (next.state === state) outcome = "conflict";
      else { outcome = "accepted"; finalSaved = next; }
    }
  } else {
    const next = applyRun(engine, reconciled, input as RunAction, at).saved;
    if (next.state !== reconciled.state) { outcome = "accepted"; finalSaved = next; }
  }

  const needsWrite = !!storage && !memory && finalSaved !== working &&
    !(rawMissing && finalSaved.journal.entries.length === 0);
  if (needsWrite) {
    try { writeRun(storage, engine, finalSaved); }
    catch { memory = true; durableFailure = true; }
  }
  if (durableFailure && storage) {
    return { saved: working, staged: finalSaved, declined: true, incompatible: false,
      memory: true, missing: false, outcome: "unavailable" };
  }
  return { saved: finalSaved, staged: finalSaved,
    declined: outcome === "conflict" || outcome === "expired",
    incompatible: false, memory, missing: false, outcome };
}

type PendingEntry = { operation: DraftOperation; blocked: boolean; dependsOn?: string };
type RunStatus = "loading" | "ready" | "memory" | "incompatible" | "recovery";

export function useDailyRun(engine: RunEngine) {
  const current = useRef(emptyRun(engine));
  const [saved, setSaved] = useState(current.current);
  const [status, setStatus] = useState<RunStatus>("loading");
  const inaccessible = useRef(false);
  const recovery = useRef(false);
  const generation = useRef(0);
  const [declined, setDeclined] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const pendingQueue = useRef<PendingEntry[]>([]);
  const [now] = useState(() => deadlineClock(Date.now, () => performance.now()));
  const adopt = useCallback((next: typeof saved) => {
    current.current = next;
    setSaved(next);
  }, []);
  const published = engine.mountain.publication === "published";

  const clearPending = useCallback((entry: PendingEntry | undefined, counted: boolean) => {
    if (entry) {
      const at = pendingQueue.current.indexOf(entry);
      if (at >= 0) pendingQueue.current.splice(at, 1);
    }
    if (counted) setPendingCount((count) => Math.max(0, count - 1));
  }, []);

  // One lock path for startup, mutations and storage-event reloads. A
  // rejected Web Lock (or its absence in published play) fails visibly as
  // `unavailable` instead of running unserialized or vanishing silently.
  const runLocked = useCallback((commit: () => OperationOutcome): Promise<OperationOutcome> => {
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (locks && typeof locks.request === "function") {
      try {
        return locks.request(runKey(engine), commit).then(
          (value) => value ?? "unchanged",
          () => { inaccessible.current = true; setStatus("memory"); return "unavailable" as OperationOutcome; });
      } catch {
        inaccessible.current = true;
        setStatus("memory");
        return Promise.resolve("unavailable" as OperationOutcome);
      }
    }
    if (published) {
      inaccessible.current = true;
      setStatus("memory");
      return Promise.resolve("unavailable");
    }
    try { return Promise.resolve(commit()); }
    catch { inaccessible.current = true; setStatus("memory"); return Promise.resolve("unavailable"); }
  }, [engine, published]);

  const handleResult = useCallback((result: TransactResult, before: SavedRun, gen: number,
    entry: PendingEntry | undefined, isLoad: boolean, allowFresh: boolean): OperationOutcome => {
    if (gen !== generation.current) return result.outcome;
    if (result.incompatible) { setStatus("incompatible"); return "unavailable"; }
    if (result.missing) {
      if (isLoad && allowFresh) {
        recovery.current = false;
        adopt(emptyRun(engine));
        setStatus(inaccessible.current ? "memory" : "ready");
        return "accepted";
      }
      recovery.current = true;
      setStatus("recovery");
      return "unavailable";
    }
    if (result.outcome === "unavailable" && result.memory) {
      inaccessible.current = true;
      setStatus("memory");
      if (entry) for (const later of pendingQueue.current)
        if (later !== entry && ((later.dependsOn && later.dependsOn === entry.operation.operationId) ||
          (rowIdOf(entry.operation) !== undefined && rowIdOf(later.operation) === rowIdOf(entry.operation))))
          later.blocked = true;
      if (published) return "unavailable";
      // Explicitly labelled memory-only development play adopts the staged
      // record for this tab; published play never adopts it.
      const staged = result.staged ?? result.saved;
      if (staged !== before) adopt(staged);
      return "unavailable";
    }
    if (result.memory) {
      inaccessible.current = true;
      setStatus("memory");
      if (published) return "unavailable";
    } else if (!isLoad) {
      setStatus((value) => value === "memory" ? value : "ready");
    } else setStatus("ready");
    if (result.outcome === "conflict" || result.outcome === "expired") {
      if (!isLoad) setDeclined((count) => count + 1);
      if (entry) for (const later of pendingQueue.current)
        if (later !== entry && ((later.dependsOn && later.dependsOn === entry.operation.operationId) ||
          (rowIdOf(entry.operation) !== undefined && rowIdOf(later.operation) === rowIdOf(entry.operation))))
          later.blocked = true;
    }
    if (result.saved !== before) adopt(result.saved);
    return result.outcome;
  }, [adopt, engine, published]);

  const send = useCallback((input: DailyRunAction): Promise<OperationOutcome> => {
    const requestedAt = now();
    if (recovery.current) return Promise.resolve("unavailable");
    // Authoritative dispatch guard: a checked Lock cannot bypass draft
    // intentions still queued ahead of it in this tab.
    if (input.type === "lockChecked" && pendingQueue.current.length > 0) {
      setDeclined((count) => count + 1);
      return Promise.resolve("conflict");
    }
    let entry: PendingEntry | undefined, effectiveInput = input;
    if (input.type === "draftOp") {
      let operation = input.operation;
      if (operation.kind === "toggleStatement") {
        const state = current.current.state;
        const intended: string[] = state.phase === "active" && state.draft.kind === "finalFive"
          ? [...state.draft.statements] : [];
        for (const queued of pendingQueue.current) {
          const op = queued.operation;
          if (op.kind !== "toggleStatement" && op.kind !== "setStatement") continue;
          const at = intended.indexOf(op.id);
          const want = op.selected ?? at < 0;
          if (want && at < 0) intended.push(op.id);
          if (!want && at >= 0) intended.splice(at, 1);
        }
        operation = { ...operation, selected: !intended.includes(operation.id) };
      }
      const chained = chainDraftOperation(pendingQueue.current.map(({ operation: op }) => op), operation);
      entry = { operation: chained.operation, blocked: chained.blocked, dependsOn: chained.dependsOn };
      pendingQueue.current.push(entry);
      effectiveInput = { ...input, operation: chained.operation };
    }
    const counted = input.type === "draftOp" || input.type === "lockChecked" || input.type === "chooseAndLock";
    if (counted) setPendingCount((count) => count + 1);
    let cleared = false;
    const clearOnce = () => { if (!cleared) { cleared = true; clearPending(entry, counted); } };
    const gen = generation.current;
    const commit = (): OperationOutcome => {
      try {
        // Lifecycle callbacks (load/tick/present) queued by a mount that has
        // since been cleaned up are obsolete: a remount issues its own, so
        // executing them now could only write for a superseded generation
        // or engine. Draft/lock/answer operations submitted while mounted
        // are legitimate intent and still complete under the lock; their
        // adoption remains generation-guarded in handleResult.
        if (gen !== generation.current && (input.type === "tick" || input.type === "present")) return "unchanged";
        if (input.type === "present" && document.hidden) return "unchanged";
        if (inaccessible.current && published) return "unavailable";
        let storage: RunStorage | null = null;
        if (!inaccessible.current) {
          try { storage = localStorage; } catch { /* memory handling below */ }
        }
        const before = current.current;
        const result = entry?.blocked
          ? { ...transactRun(engine, storage, before, { type: "tick" }, now()), outcome: "conflict" as OperationOutcome, declined: true }
          : transactRun(engine, storage, before, effectiveInput,
              effectiveInput.type === "answer" ? requestedAt : now());
        return handleResult(result, before, gen, entry, false, false);
      } finally { clearOnce(); }
    };
    return runLocked(commit).then(
      (outcome) => { clearOnce(); return outcome; },
      () => { clearOnce(); return "unavailable" as OperationOutcome; });
  }, [engine, handleResult, now, published, runLocked, clearPending]);

  const loadInternal = useCallback((allowFresh: boolean): Promise<OperationOutcome> => {
    const gen = generation.current;
    const commit = (): OperationOutcome => {
      // A load queued by a previous mount/engine generation is obsolete
      // once cleanup has run; the current mount issues its own load. Skip
      // before transactRun so the stale callback performs no durable write.
      if (gen !== generation.current) return "unchanged";
      if (recovery.current && !allowFresh) return "unavailable";
      let storage: RunStorage | null = null;
      if (!inaccessible.current) {
        try { storage = localStorage; } catch { inaccessible.current = true; }
      }
      if (!storage) {
        inaccessible.current = true;
        if (gen === generation.current) setStatus("memory");
        return "unavailable";
      }
      const before = current.current;
      const result = transactRun(engine, storage, before, { type: "tick" }, now());
      return handleResult(result, before, gen, undefined, true, allowFresh);
    };
    return runLocked(commit).then(
      (outcome) => outcome,
      () => "unavailable" as OperationOutcome);
  }, [engine, handleResult, now, runLocked]);

  const load = useCallback(() => loadInternal(false), [loadInternal]);
  const recover = useCallback(() => {
    recovery.current = false;
    return loadInternal(true);
  }, [loadInternal]);

  useEffect(() => {
    generation.current += 1;
    void loadInternal(false);
    const changed = (event: StorageEvent) => {
      if (event.key !== null && event.key !== runKey(engine)) return;
      if (event.newValue === null && (event.key === null || event.key === runKey(engine))) {
        if (current.current.journal.entries.length > 0) {
          recovery.current = true;
          setStatus("recovery");
          return;
        }
      }
      void loadInternal(false);
    };
    const reconcile = () => { if (!document.hidden) void send({ type: "tick" }); };
    window.addEventListener("storage", changed);
    document.addEventListener("visibilitychange", reconcile);
    window.addEventListener("pageshow", reconcile);
    return () => {
      generation.current += 1;
      window.removeEventListener("storage", changed);
      document.removeEventListener("visibilitychange", reconcile);
      window.removeEventListener("pageshow", reconcile);
    };
  }, [engine, loadInternal, send]);

  const state = saved.state;
  const opensAt = state.phase === "countdown" && state.stage === "impossible" && engine.rules.base.interaction === "immediate"
    ? state.opensAt : undefined;
  useEffect(() => {
    if (opensAt === undefined || status !== "ready" && status !== "memory") return;
    let frame = 0;
    function present() {
      if (document.hidden) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { void send({ type: "present" }); });
    }
    const timer = window.setTimeout(present, Math.max(0, opensAt - now() + 1));
    const reinstate = () => { if (now() >= opensAt) present(); };
    document.addEventListener("visibilitychange", reinstate);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", reinstate);
    };
  }, [now, opensAt, send, status]);
  useEffect(() => {
    if (status === "loading" || status === "incompatible" || status === "recovery" || state.phase === "intro" || state.phase === "complete") return;
    const deadline = state.phase === "countdown" && opensAt === undefined ? state.opensAt
      : state.phase === "active" ? state.deadline : null;
    const alreadyDecided = state.phase === "resolved" && (state.result.stage === "finalFive" || !state.result.passed) ||
      state.phase === "visual" && (state.request.kind === "reveal" || !state.results.at(-1)?.passed);
    const due = Math.min(deadline ?? Infinity, (!alreadyDecided ? state.expiresAt : null) ?? Infinity);
    if (!Number.isFinite(due)) return;
    const timer = window.setTimeout(() => { void send({ type: "tick" }); }, Math.max(1, due - now() + 1));
    return () => clearTimeout(timer);
  }, [now, opensAt, send, state, status]);

  const rows = state.phase === "active" && state.draft.kind === "recall" && saved.journal.schema === 3 &&
    saved.journal.ridge?.challenge === state.challenge ? saved.journal.ridge.rows : [];
  const draftRev = saved.journal.schema === 3 ? saved.journal.draftRev : undefined;
  return { state, status, send, now, declined, rows, draftRev, pending: pendingCount > 0, recover };
}
