import { initialRun, type RunAction, type RunEngine, type RunState, type Submission } from "./run";

type Entry = { at: number; action: RunAction };
type Deadlines = { question: number | null; attempt: number | null };
export type RidgeRow = { id: string; value: string; rev: string };
export type RidgeDraft = { challenge: string; rows: readonly RidgeRow[] };
// Schema 3 is a flat envelope around the replay journal (entries/deadlines)
// plus the active editable draft metadata: Ridge rows carry a durable
// revision each, and `draftRev` is the revision of the whole active draft.
// Non-editable phases carry neither a Ridge draft nor `draftRev` (countdown
// Ridge keeps only its empty row list, as in schema 2).
type Journal = { schema: 1 | 2 | 3; puzzle: string; content: string; rules: string; entries: readonly Entry[]; deadlines?: Deadlines; ridge?: RidgeDraft; draftRev?: string };
export type SavedRun = { journal: Journal; state: RunState };

export function freshRowId(): string { return globalThis.crypto.randomUUID(); }
export function freshRevision(): string { return globalThis.crypto.randomUUID(); }
const stripDraftMeta = (action: RunAction): RunAction => {
  const copy = { ...action } as RunAction & { rowIds?: string[]; rowRevs?: string[]; nextDraftRev?: string };
  delete copy.rowIds;
  delete copy.rowRevs;
  delete copy.nextDraftRev;
  return copy;
};
const ridgeValues = (rows: readonly { value: string }[]) => rows.map(({ value }) => value);
const submittedValues = (submission: Submission): readonly string[] =>
  submission.kind === "impossible" ? submission.option === null ? [] : [submission.option]
    : submission.kind === "recall" ? submission.guesses : submission.statements;
type Store = Pick<Storage, "getItem" | "setItem">;

const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((s) => typeof s === "string");
const string = (value: unknown): value is string => typeof value === "string";
const submission = (value: unknown): value is Submission => object(value) && (
  value.kind === "impossible" && (value.option === null || string(value.option)) ||
  value.kind === "recall" && strings(value.guesses) ||
  value.kind === "finalFive" && strings(value.statements)
);
const uniqueTokens = (value: unknown, count: number) =>
  strings(value) && value.length === count && new Set(value).size === value.length &&
  value.every((token) => token.length > 0);
const action = (value: unknown): value is RunAction => {
  if (!object(value)) return false;
  switch (value.type) {
    case "start": return value.mode === "standard" || value.mode === "extended" || value.mode === "untimed";
    case "choose": case "lock": return string(value.challenge);
    case "answer": return string(value.challenge) && string(value.option);
    case "draft": {
      if (!string(value.challenge) || !submission(value.submission)) return false;
      const count = value.submission.kind === "recall" ? value.submission.guesses.length
        : value.submission.kind === "finalFive" ? value.submission.statements.length : 0;
      if (value.rowIds !== undefined && !uniqueTokens(value.rowIds, count)) return false;
      if (value.rowRevs !== undefined && !uniqueTokens(value.rowRevs, count)) return false;
      if (value.nextDraftRev !== undefined && (!string(value.nextDraftRev) || !value.nextDraftRev)) return false;
      return true;
    }
    case "visualDone": return string(value.id);
    case "tick": case "continue": case "beginSummit": case "present": return true;
    default: return false;
  }
};
export function runKey(engine: RunEngine) {
  const { mountain } = engine;
  const group = mountain.publication === "published" ? "official"
    : "recall" in mountain.stages ? "practice" : "practice-impossible";
  return `dailypeak:${group}:${mountain.id}`;
}

export function emptyRun(engine: RunEngine): SavedRun {
  return { state: initialRun, journal: {
    schema: 3, puzzle: engine.mountain.id, content: engine.mountain.version, rules: engine.rules.version, entries: [],
  } };
}

function absoluteDeadlines(engine: RunEngine, state: RunState, previous?: Deadlines): Deadlines | undefined {
  return engine.rules.base.interaction === "immediate" && state.phase === "active" && state.stage === "impossible"
    ? { question: state.deadline, attempt: state.expiresAt } : previous;
}

const editableActive = (engine: RunEngine, state: RunState) =>
  state.phase === "active" &&
  (state.stage === "recall" || state.stage === "finalFive" ||
    (state.stage === "impossible" && engine.rules.base.interaction !== "immediate"));

export function restoreRun(raw: string, engine: RunEngine): SavedRun | undefined {
  try {
    if (raw.length > 2_000_000) return undefined;
    const value: unknown = JSON.parse(raw);
    const empty = emptyRun(engine);
    if (!object(value) || (value.schema !== 1 && value.schema !== 2 && value.schema !== 3) || value.puzzle !== empty.journal.puzzle ||
      value.content !== empty.journal.content || value.rules !== empty.journal.rules || !Array.isArray(value.entries)) return undefined;
    const schema = value.schema as 1 | 2 | 3;
    const entries: Entry[] = [];
    let state = initialRun as RunState, last = 0;
    let deadlines: Deadlines | undefined;
    for (const entry of value.entries as unknown[]) {
      if (!object(entry) || typeof entry.at !== "number" || !Number.isSafeInteger(entry.at) || entry.at < last || !action(entry.action))
        return undefined;
      const next = engine.dispatch(state, entry.action, entry.at).state;
      if (next === state) return undefined;
      entries.push({ at: entry.at, action: stripDraftMeta(entry.action) });
      last = entry.at;
      state = next;
      deadlines = absoluteDeadlines(engine, state, deadlines);
    }
    if (value.deadlines !== undefined && (!object(value.deadlines) || !deadlines ||
      value.deadlines.question !== deadlines.question || value.deadlines.attempt !== deadlines.attempt)) return undefined;
    let ridge: RidgeDraft | undefined;
    if (value.ridge !== undefined) {
      if (schema === 1 || !object(value.ridge) || !string(value.ridge.challenge) || !value.ridge.challenge ||
        !Array.isArray(value.ridge.rows)) return undefined;
      const rows: RidgeRow[] = [], ids = new Set<string>(), revs = new Set<string>();
      for (const row of value.ridge.rows as unknown[]) {
        if (!object(row) || !string(row.id) || !row.id || !string(row.value) || ids.has(row.id)) return undefined;
        ids.add(row.id);
        if (schema === 3) {
          if (!string(row.rev) || !row.rev || revs.has(row.rev)) return undefined;
          revs.add(row.rev);
          rows.push({ id: row.id, value: row.value, rev: row.rev });
        } else {
          if (row.rev !== undefined) return undefined;
          // Schema 2 rows are validated here without revisions; migration
          // assigns durable revisions once when they are adopted.
          rows.push({ id: row.id, value: row.value } as RidgeRow);
        }
      }
      ridge = { challenge: value.ridge.challenge, rows };
    }
    const draftRev = value.draftRev;
    if (schema === 3) {
      const hasDraftRev = string(draftRev) && draftRev.length > 0;
      if (value.draftRev !== undefined && !hasDraftRev) return undefined;
      if (state.phase === "active" && state.stage === "recall") {
        const guesses = submittedValues(state.draft);
        if (!ridge || !hasDraftRev || ridge.challenge !== state.challenge || ridge.rows.length !== guesses.length ||
          ridge.rows.some((row, index) => row.value !== guesses[index])) return undefined;
      } else if (state.phase === "countdown" && state.stage === "recall") {
        if (!ridge || draftRev !== undefined || ridge.challenge !== state.challenge || ridge.rows.length !== 0) return undefined;
      } else if (editableActive(engine, state)) {
        if (ridge || !hasDraftRev) return undefined;
      } else if (ridge || draftRev !== undefined) return undefined;
    } else {
      if (draftRev !== undefined) return undefined;
      // Schema 1 predates durable Ridge rows; only schema 2 journals carry
      // the ridge consistency requirement proven before migration.
      if (schema === 2 && state.phase === "active" && state.stage === "recall") {
        const guesses = submittedValues(state.draft);
        if (!ridge || ridge.challenge !== state.challenge || ridge.rows.length !== guesses.length ||
          ridge.rows.some((row, index) => row.value !== guesses[index])) return undefined;
      } else if (schema === 2 && state.phase === "countdown" && state.stage === "recall") {
        if (!ridge || ridge.challenge !== state.challenge || ridge.rows.length !== 0) return undefined;
      } else if (schema === 2 && ridge) return undefined;
    }
    const journal: Journal = { ...empty.journal, schema, entries,
      ...(deadlines && { deadlines }), ...(ridge && { ridge }) };
    if (schema === 3 && string(draftRev)) journal.draftRev = draftRev;
    return { state, journal };
  } catch { return undefined; }
}

export function needsMigration(saved: SavedRun): boolean {
  return saved.journal.schema !== 3;
}
export const needsRidgeMigration = needsMigration;

export function migrateRun(saved: SavedRun): SavedRun {
  if (saved.journal.schema === 3) return saved;
  const { state } = saved;
  const previousRidge = saved.journal.ridge;
  const previousRows = previousRidge && (state.phase === "active" || state.phase === "countdown") &&
    previousRidge.challenge === state.challenge ? previousRidge.rows : undefined;
  let ridge: RidgeDraft | undefined, draftRev: string | undefined;
  if (state.phase === "active" && state.stage === "recall") {
    // Schema 2 keeps its valid IDs and gains a revision per row (and for the
    // draft) exactly once; schema 1 replay assigns fresh identities.
    const guesses = submittedValues(state.draft);
    ridge = { challenge: state.challenge, rows: guesses.map((value, index) => ({
      id: previousRows?.[index]?.id ?? freshRowId(), value, rev: freshRevision(),
    })) };
    draftRev = freshRevision();
  } else if (state.phase === "countdown" && state.stage === "recall") {
    ridge = previousRows && previousRows.length === 0 ? { challenge: state.challenge, rows: [] }
      : { challenge: state.challenge, rows: [] };
  } else if (state.phase === "active" && state.stage === "finalFive") {
    draftRev = freshRevision();
  }
  // Manual (non-immediate) Base Camp is also editable, but migrateRun has no
  // engine to tell it apart from immediate production Base Camp;
  // migrateRunForEngine adds that draft revision where it belongs.
  const journal: Journal = { ...saved.journal, schema: 3,
    entries: saved.journal.entries.map((entry) => ({ at: entry.at, action: stripDraftMeta(entry.action) })) };
  if (ridge) journal.ridge = ridge; else delete journal.ridge;
  if (draftRev) journal.draftRev = draftRev; else delete journal.draftRev;
  return { state, journal };
}

/** Engine-aware migration used by the transaction coordinator. */
export function migrateRunForEngine(engine: RunEngine, saved: SavedRun): SavedRun {
  const migrated = migrateRun(saved);
  if (saved.journal.schema === 3) return migrated;
  if (editableActive(engine, saved.state) && migrated.journal.draftRev === undefined &&
    !(saved.state.phase === "active" && saved.state.stage === "recall")) {
    return { state: migrated.state, journal: { ...migrated.journal, draftRev: freshRevision() } };
  }
  return migrated;
}

export function readRun(store: Store, engine: RunEngine): SavedRun | undefined {
  const raw = store.getItem(runKey(engine));
  return raw === null ? emptyRun(engine) : restoreRun(raw, engine);
}

function draftAfter(engine: RunEngine, previous: Journal, previousState: RunState, state: RunState,
  input: RunAction, rowIds: unknown, rowRevs: unknown, nextDraftRevInput: unknown): { ridge?: RidgeDraft; draftRev?: string } {
  if (state.phase === "countdown" && state.stage === "recall")
    return previous.ridge?.challenge === state.challenge && previous.ridge.rows.length === 0
      ? { ridge: previous.ridge } : { ridge: { challenge: state.challenge, rows: [] } };
  if (state.phase !== "active") return {};
  const supplied = string(nextDraftRevInput) && nextDraftRevInput ? nextDraftRevInput : undefined;
  const semanticChanged = previousState.phase !== "active" || previousState.challenge !== state.challenge ||
    JSON.stringify(submittedValues(previousState.draft)) !== JSON.stringify(submittedValues(state.draft));
  const draftRev = editableActive(engine, state)
    ? supplied ?? (semanticChanged || !previous.draftRev ? freshRevision() : previous.draftRev)
    : undefined;
  if (state.stage !== "recall") return draftRev ? { draftRev } : {};
  const guesses = submittedValues(state.draft);
  const previousRows = previous.ridge?.challenge === state.challenge ? previous.ridge.rows : [];
  let rows: RidgeRow[];
  if (input.type === "draft" && input.challenge === state.challenge && uniqueTokens(rowIds, guesses.length)) {
    const ids = rowIds as string[];
    const revsValid = uniqueTokens(rowRevs, guesses.length);
    rows = guesses.map((value, index) => {
      const id = ids[index];
      const prior = previousRows.find((row) => row.id === id);
      const rev = revsValid ? (rowRevs as string[])[index]
        : prior && prior.value === value && prior.rev ? prior.rev : freshRevision();
      return { id, value, rev };
    });
  } else if (previous.ridge?.challenge === state.challenge &&
    JSON.stringify(ridgeValues(previousRows)) === JSON.stringify(guesses)) {
    rows = previousRows.map((row) => ({ id: row.id, value: row.value, rev: row.rev || freshRevision() }));
  } else {
    const used = new Set<number>();
    const matched: (RidgeRow | null)[] = guesses.map((value) => {
      const index = previousRows.findIndex((row, i) => !used.has(i) && row.value === value);
      if (index < 0) return null;
      used.add(index);
      const prior = previousRows[index];
      return { id: prior.id, value, rev: prior.rev || freshRevision() };
    });
    rows = guesses.map((value, index) => {
      const hit = matched[index];
      if (hit) return hit;
      // A same-length positional change is an edit of that row's identity.
      if (guesses.length === previousRows.length && !used.has(index)) {
        used.add(index);
        return { id: previousRows[index].id, value, rev: freshRevision() };
      }
      return { id: freshRowId(), value, rev: freshRevision() };
    });
  }
  return { ridge: { challenge: state.challenge, rows }, draftRev };
}

export function applyRun(engine: RunEngine, saved: SavedRun, input: RunAction, now: number) {
  const at = Math.max(saved.journal.entries.at(-1)?.at ?? 0, now);
  const next = engine.dispatch(saved.state, input, at);
  if (next.state === saved.state) return { saved, events: next.events };
  // Replace consecutive draft edits within one challenge with the latest full
  // draft. If that draft is back to the value preceding the edited run, drop
  // the run entirely: replaying a draft equal to the preceding draft would
  // be a no-op entry and restoreRun rightly rejects no-op entries. The
  // preceding value is found by replaying the journal before the run, since
  // the run's first entry may itself have opened the stage from countdown
  // (a draft dispatched exactly at opensAt): dropping it must keep an
  // opening entry at the same time or replay would stall in countdown.
  const entries = saved.journal.entries;
  const previous = entries.at(-1)?.action;
  const replace = previous?.type === "draft" && input.type === "draft" && previous.challenge === input.challenge &&
    saved.state.phase === "active" && next.state.phase === "active";
  const action = stripDraftMeta(input);
  let journalEntries: readonly Entry[] = [...entries, { at, action }];
  if (replace && input.type === "draft") {
    let start = entries.length;
    while (start > 0) {
      const runAction = entries[start - 1].action;
      if (runAction.type !== "draft" || runAction.challenge !== input.challenge) break;
      start -= 1;
    }
    let baselineState: RunState = initialRun;
    for (const entry of entries.slice(0, start)) baselineState = engine.dispatch(baselineState, entry.action, entry.at).state;
    const baselineValues = baselineState.phase === "active" && baselineState.challenge === input.challenge
      ? submittedValues(baselineState.draft)
      : baselineState.phase === "countdown" && baselineState.challenge === input.challenge ? [] : undefined;
    if (baselineValues !== undefined && JSON.stringify(submittedValues(input.submission)) === JSON.stringify(baselineValues)) {
      journalEntries = baselineState.phase === "countdown"
        ? [...entries.slice(0, start), { at: entries[start].at,
            action: engine.rules.base.interaction === "immediate" ? { type: "present" } as const : { type: "tick" } as const }]
        : entries.slice(0, start);
    } else {
      journalEntries = [...entries.slice(0, start), { at, action }];
    }
  }
  const deadlines = absoluteDeadlines(engine, next.state, saved.journal.deadlines);
  const meta = draftAfter(engine, saved.journal, saved.state, next.state, input,
    (input as { rowIds?: unknown }).rowIds, (input as { rowRevs?: unknown }).rowRevs,
    (input as { nextDraftRev?: unknown }).nextDraftRev);
  const journal: Journal = { ...saved.journal, schema: 3,
    entries: journalEntries,
    ...(deadlines && { deadlines }) };
  if (meta.ridge) journal.ridge = meta.ridge; else delete journal.ridge;
  if (meta.draftRev) journal.draftRev = meta.draftRev; else delete journal.draftRev;
  return { saved: { state: next.state, journal }, events: next.events };
}

// Which run keys this JS context has actually seen durably present (or
// successfully written) in a given store. A missing key is only a removal
// to recover from when the key was previously observed; a never-written
// store may still be seeded by its first transaction.
const observedRuns = new WeakMap<object, Set<string>>();
export function noteRunObserved(store: object, key: string) {
  let keys = observedRuns.get(store);
  if (!keys) { keys = new Set(); observedRuns.set(store, keys); }
  keys.add(key);
}
export function runWasObserved(store: object, key: string): boolean {
  return observedRuns.get(store)?.has(key) ?? false;
}

export function writeRun(store: Store, engine: RunEngine, saved: SavedRun) {
  const key = runKey(engine);
  store.setItem(key, JSON.stringify(saved.journal));
  noteRunObserved(store, key);
}
