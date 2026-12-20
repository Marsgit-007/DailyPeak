import { initialRun, type RunAction, type RunEngine, type RunState, type Submission } from "./run";

type Entry = { at: number; action: RunAction };
type Deadlines = { question: number | null; attempt: number | null };
type Journal = { schema: 1; puzzle: string; content: string; rules: string; entries: readonly Entry[]; deadlines?: Deadlines };
export type SavedRun = { journal: Journal; state: RunState };
type Store = Pick<Storage, "getItem" | "setItem">;

const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((s) => typeof s === "string");
const string = (value: unknown): value is string => typeof value === "string";
const submission = (value: unknown): value is Submission => object(value) && (
  value.kind === "impossible" && (value.option === null || string(value.option)) ||
  value.kind === "recall" && strings(value.guesses) ||
  value.kind === "finalFive" && strings(value.statements)
);
const action = (value: unknown): value is RunAction => {
  if (!object(value)) return false;
  switch (value.type) {
    case "start": return value.mode === "standard" || value.mode === "extended" || value.mode === "untimed";
    case "choose": case "lock": return string(value.challenge);
    case "answer": return string(value.challenge) && string(value.option);
    case "draft": return string(value.challenge) && submission(value.submission);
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
    schema: 1, puzzle: engine.mountain.id, content: engine.mountain.version, rules: engine.rules.version, entries: [],
  } };
}

function absoluteDeadlines(engine: RunEngine, state: RunState, previous?: Deadlines): Deadlines | undefined {
  return engine.rules.base.interaction === "immediate" && state.phase === "active" && state.stage === "impossible"
    ? { question: state.deadline, attempt: state.expiresAt } : previous;
}

export function restoreRun(raw: string, engine: RunEngine): SavedRun | undefined {
  try {
    if (raw.length > 2_000_000) return undefined;
    const value: unknown = JSON.parse(raw);
    const empty = emptyRun(engine);
    if (!object(value) || value.schema !== 1 || value.puzzle !== empty.journal.puzzle ||
      value.content !== empty.journal.content || value.rules !== empty.journal.rules || !Array.isArray(value.entries)) return undefined;
    const entries: Entry[] = [];
    let state = initialRun as RunState, last = 0;
    let deadlines: Deadlines | undefined;
    for (const entry of value.entries as unknown[]) {
      if (!object(entry) || typeof entry.at !== "number" || !Number.isSafeInteger(entry.at) || entry.at < last || !action(entry.action))
        return undefined;
      const next = engine.dispatch(state, entry.action, entry.at).state;
      if (next === state) return undefined;
      entries.push({ at: entry.at, action: entry.action });
      last = entry.at;
      state = next;
      deadlines = absoluteDeadlines(engine, state, deadlines);
    }
    if (value.deadlines !== undefined && (!object(value.deadlines) || !deadlines ||
      value.deadlines.question !== deadlines.question || value.deadlines.attempt !== deadlines.attempt)) return undefined;
    return { state, journal: { ...empty.journal, entries, ...(deadlines && { deadlines }) } };
  } catch { return undefined; }
}

export function readRun(store: Store, engine: RunEngine): SavedRun | undefined {
  const raw = store.getItem(runKey(engine));
  return raw === null ? emptyRun(engine) : restoreRun(raw, engine);
}

export function applyRun(engine: RunEngine, saved: SavedRun, input: RunAction, now: number) {
  const at = Math.max(saved.journal.entries.at(-1)?.at ?? 0, now);
  const next = engine.dispatch(saved.state, input, at);
  if (next.state === saved.state) return { saved, events: next.events };
  // Replace consecutive draft edits within one challenge with the latest full draft.
  const entries = saved.journal.entries;
  const previous = entries.at(-1)?.action;
  const replace = previous?.type === "draft" && input.type === "draft" && previous.challenge === input.challenge &&
    saved.state.phase === "active" && next.state.phase === "active";
  const deadlines = absoluteDeadlines(engine, next.state, saved.journal.deadlines);
  return { saved: { state: next.state, journal: { ...saved.journal,
    entries: [...(replace ? entries.slice(0, -1) : entries), { at, action: input }],
    ...(deadlines && { deadlines }) } }, events: next.events };
}

export function writeRun(store: Store, engine: RunEngine, saved: SavedRun) {
  store.setItem(runKey(engine), JSON.stringify(saved.journal));
}
