"use client";

import { useCallback, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { challenges, normaliseAnswer, type Challenge, type DailyMountain, type Impossible } from "../game/daily";
import { fixtureRules, fixtureValidator } from "../game/fixture";
import { createRunEngine, type Mode, type RunEngine, type StageResult, type Submission } from "../game/run";
import { runSummary, type CompleteRunState, type RunSummaryRow } from "../game/run-summary";
import { advanceSummitReveal, summitRevealView } from "../game/summit-reveal";
import { Timer } from "./stage-timer";
import { DailyMountainScene } from "./daily-mountain-scene";
import { useDailyRun, type OperationOutcome } from "./use-daily-run";
import { DailyShell, ExpeditionTitle, ScenePanel, useOpening } from "./daily-shell";
import { AnswerReveal } from "./base-camp-game";
import type { DraftOperation } from "./use-daily-run";
import type { RidgeRow } from "../game/storage";
import { metres } from "../environment/vertical-traversal";

const trimAsciiWhitespace = (value: string) =>
  value.replace(/^[ \t\n\v\f\r]+/, "").replace(/[ \t\n\v\f\r]+$/, "");
const reviewNotice = "Saved choices may have changed. Review them before locking.";

export function AnswerInput({ question, draft, cap, change, lock, rows, conflict = 0, pending = false, draftRev, chooseAndLock }: {
  question: Challenge; draft: Submission; cap: number; change: (operation: DraftOperation) => Promise<OperationOutcome> | void;
  lock: (expected: Submission, rows?: readonly RidgeRow[], draftRev?: string) => Promise<OperationOutcome> | void; rows?: readonly RidgeRow[];
  conflict?: number; pending?: boolean; draftRev?: string;
  chooseAndLock?: (option: string, draftRev?: string) => Promise<OperationOutcome> | void;
}) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; from: string; rev?: string; value: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [pendingEdits, setPendingEdits] = useState<{ id: string; to: string; rev?: string }[]>([]);
  const submittedRef = useRef(false);
  const conflictRef = useRef(conflict);
  // Synchronous mirrors make the blur -> Lock barrier authoritative in the
  // same gesture, before React has re-rendered the state above.
  const blockedRef = useRef(false);
  const pendingEditsRef = useRef<{ id: string; to: string; rev?: string }[]>([]);
  const composingRef = useRef(false);
  const setBlockedBoth = (value: boolean) => { blockedRef.current = value; setBlocked(value); };
  const setPendingEditsBoth = (next: { id: string; to: string; rev?: string }[]) => {
    pendingEditsRef.current = next;
    setPendingEdits(next);
  };
  const trackOutcome = (maybe: Promise<OperationOutcome> | void) => {
    if (maybe && typeof maybe.then === "function") void maybe.then((outcome) => {
      if (outcome === "conflict" || outcome === "expired" || outcome === "unavailable") {
        setBlockedBoth(true);
        setNotice(reviewNotice);
      }
    });
  };
  let conflictChanged = false;
  if (conflict !== conflictRef.current) {
    conflictChanged = true;
    conflictRef.current = conflict;
    setNotice(reviewNotice);
    blockedRef.current = true;
    setBlocked(true);
    submittedRef.current = false;
    if (submitted) setSubmitted(false);
  }
  const indexOfId = (id: string) => rows?.findIndex((row) => row.id === id) ?? -1;
  const pendingTo = (id: string) => pendingEdits.find((entry) => entry.id === id)?.to;
  const savedValue = (id: string) => {
    const index = indexOfId(id);
    return draft.kind === "recall" && index >= 0 ? pendingTo(id) ?? draft.guesses[index] : undefined;
  };
  // A pending edit is acknowledged once the saved draft carries its exact
  // value for that ID under a changed row revision (value alone suffices
  // for revision-less harness rows). Once no transaction is pending and it
  // still has not landed, it was declined or invalidated: keep Lock blocked
  // for review. Older acknowledgements never clear a newer intention,
  // because the surviving entry is the latest one recorded for that row.
  if (pendingEdits.length && draft.kind === "recall") {
    const remaining = pendingEdits.filter((entry) => {
      const index = indexOfId(entry.id);
      if (index < 0) return true;
      const row = rows?.[index];
      const acked = draft.guesses[index] === entry.to &&
        (!entry.rev || !row?.rev || row.rev !== entry.rev);
      return !acked;
    });
    if (remaining.length !== pendingEdits.length) {
      pendingEditsRef.current = remaining;
      setPendingEdits(remaining);
      if (!remaining.length && !conflictChanged && !pending) { blockedRef.current = false; setBlocked(false); setNotice(""); }
    } else if (!pending) {
      pendingEditsRef.current = [];
      setPendingEdits([]);
      blockedRef.current = true;
      setBlocked(true);
      setNotice(reviewNotice);
    }
  }
  function add(event: FormEvent) {
    event.preventDefault();
    if (composingRef.current) return;
    if (draft.kind !== "recall") return;
    const guess = trimAsciiWhitespace(text);
    const intended = draft.guesses.map((existing, index) => {
      const id = rows?.[index]?.id;
      return id ? pendingTo(id) ?? existing : existing;
    });
    if (!guess || intended.length >= cap
      || intended.some((existing) => normaliseAnswer(existing) === normaliseAnswer(guess))) {
      if (guess) setNotice("That guess was not added. Your saved guesses are unchanged.");
      return;
    }
    trackOutcome(change({ kind: "addGuess", guess }));
    setText("");
    setNotice("");
  }
  function commitEdit(id: string, from: string, value: string, rev?: string) {
    if (draft.kind !== "recall") return;
    const guess = trimAsciiWhitespace(value);
    const current = savedValue(id);
    if (guess === current) { setNotice(""); return; }
    const duplicate = draft.guesses.some((existing, other) => {
      const otherId = rows?.[other]?.id;
      const otherValue = otherId ? pendingTo(otherId) ?? existing : existing;
      return other !== indexOfId(id) && normaliseAnswer(otherValue) === normaliseAnswer(guess);
    });
    if (!guess || guess.length > 150 || current !== from || duplicate) {
      setNotice("That edit was not saved. Your saved guesses are unchanged.");
      setBlockedBoth(true);
      return;
    }
    trackOutcome(change({ kind: "editGuess", id, from, to: guess, ...(rev ? { rev } : {}) }));
    setPendingEditsBoth([...pendingEditsRef.current.filter((entry) => entry.id !== id), { id, to: guess, ...(rev ? { rev } : {}) }]);
    setNotice("");
    setBlockedBoth(true);
  }
  function requestLock() {
    if (editing) {
      const saved = savedValue(editing.id);
      if (saved === undefined || trimAsciiWhitespace(editing.value) !== saved) {
        commitEdit(editing.id, editing.from, editing.value, editing.rev);
        setEditing(null);
        return;
      }
      setEditing(null);
    }
    if (pending || pendingEditsRef.current.length) {
      setBlockedBoth(true);
      setNotice(reviewNotice);
      return;
    }
    if (blockedRef.current) {
      setBlockedBoth(false);
      setNotice("Review your saved choices, then press Lock again.");
      return;
    }
    const expected: Submission = draft.kind === "recall" ? { kind: "recall", guesses: [...draft.guesses] }
      : draft.kind === "finalFive" ? { kind: "finalFive", statements: [...draft.statements] } : draft;
    trackOutcome(lock(expected, draft.kind === "recall" && rows && rows.length === draft.guesses.length
      ? rows.map((row) => ({ ...row })) : undefined, draftRev));
  }
  function removeGuess(id: string) {
    const wasEditing = editing?.id === id;
    if (wasEditing) setEditing(null);
    const from = savedValue(id);
    const index = indexOfId(id);
    const rev = wasEditing ? editing.rev : rows?.[index]?.rev;
    if (from !== undefined) trackOutcome(change({ kind: "removeGuess", id, from, ...(rev ? { rev } : {}) }));
    if (pendingTo(id) !== undefined) {
      setPendingEditsBoth(pendingEditsRef.current.filter((entry) => entry.id !== id));
      setBlockedBoth(false);
    }
    setNotice("");
  }
  if (question.kind === "recall" && draft.kind === "recall") return <>
    <form className="daily-guess" onSubmit={add}>
      <input aria-label="Recall answer" placeholder="Add a guess" value={text} maxLength={150} autoComplete="off"
        onCompositionStart={() => { composingRef.current = true; }}
        onCompositionEnd={() => { composingRef.current = false; }}
        onChange={(event) => setText(event.target.value)} />
      <button type="submit" disabled={!trimAsciiWhitespace(text) || draft.guesses.length >= cap}>Add</button>
    </form>
    <p className="daily-count" role="status">{draft.guesses.length} of {cap} guesses</p>
    {notice && <p className="daily-notice" role="status">{notice}</p>}
    <ol className="daily-guesses" aria-label="Saved guesses">
      {draft.guesses.map((guess, index) => {
      const id = rows?.[index]?.id;
      if (!id) return null;
      const start = pendingTo(id) ?? guess;
      const active = editing?.id === id ? editing : undefined;
      const rowRev = rows?.[index]?.rev;
      return <li key={id}>
        <input aria-label={`Guess ${index + 1}`} value={active ? active.value : guess}
          maxLength={150} autoComplete="off"
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => { composingRef.current = false; }}
          onFocus={() => setEditing({ id, from: start, ...(rowRev ? { rev: rowRev } : {}), value: start })}
          onChange={(event) => setEditing({ id, from: active?.from ?? start, ...((active?.rev ?? rowRev) ? { rev: (active?.rev ?? rowRev) as string } : {}), value: event.target.value })}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            if (composingRef.current || event.nativeEvent?.isComposing) return;
            event.preventDefault();
            event.currentTarget.blur();
          }}
          onBlur={(event) => { commitEdit(active?.id ?? id, active?.from ?? start, event.currentTarget.value, active?.rev ?? rowRev); setEditing(null); }} />
        <button type="button" aria-label={`Remove guess ${index + 1}: ${guess}`} onClick={() => removeGuess(id)}>×</button>
      </li>;
    })}
    </ol>
    <button type="button" className="daily-primary" onClick={requestLock}>Lock</button>
  </>;
  if (question.kind === "impossible" && draft.kind === "impossible") return <>
    {notice && <p className="daily-notice" role="status">{notice}</p>}
    <div className="daily-choices" role="group" aria-label="Answer options">
      {question.options.map((item) => <button key={item.id} type="button" aria-pressed={draft.option === item.id}
        disabled={submitted}
        onClick={() => {
          if (blockedRef.current) { setBlockedBoth(false); setNotice("Review your saved choices, then press Lock again."); return; }
          if (submittedRef.current) return;
          submittedRef.current = true;
          setSubmitted(true);
          const reset = () => { submittedRef.current = false; setSubmitted(false); setBlockedBoth(true); setNotice(reviewNotice); };
          if (chooseAndLock) {
            const maybe = chooseAndLock(item.id, draftRev);
            if (maybe && typeof maybe.then === "function") void maybe.then((outcome) => {
              if (outcome === "conflict" || outcome === "unavailable") reset();
            });
          } else {
            trackOutcome(change({ kind: "chooseOption", option: item.id, ...(draftRev ? { draftRev } : {}) }));
            trackOutcome(lock({ kind: "impossible", option: item.id }, undefined, draftRev));
          }
        }}>{item.text}</button>)}
    </div>
  </>;
  if (question.kind === "finalFive" && draft.kind === "finalFive") return <>
    {notice && <p className="daily-notice" role="status">{notice}</p>}
    <div className="daily-choices daily-summit-choices" role="group" aria-label="Choose statements">
      {question.statements.map((item) => {
        const selected = draft.statements.includes(item.id);
        return <button key={item.id} type="button" aria-pressed={selected} disabled={!selected && draft.statements.length >= cap}
          onClick={() => {
            trackOutcome(change({ kind: "toggleStatement", id: item.id, selected: !selected, ...(draftRev ? { draftRev } : {}) }));
            setBlockedBoth(false);
            setNotice("");
          }}>{item.text}</button>;
      })}
    </div>
    <p className="daily-count" role="status">{draft.statements.length} of {cap} selected</p>
    <button type="button" className="daily-primary" disabled={!draft.statements.length}
      onClick={() => {
        if (blockedRef.current) { setBlockedBoth(false); setNotice("Review your saved choices, then press Lock again."); return; }
        if (pending || pendingEditsRef.current.length) { setBlockedBoth(true); setNotice(reviewNotice); return; }
        trackOutcome(lock({ kind: "finalFive", statements: [...draft.statements] }, undefined, draftRev));
      }}>Lock</button>
  </>;
  return null;
}

function Result({ result, question }: { result: StageResult; question?: Challenge }) {
  const labels = { correct: "Correct", incorrect: "Incorrect", impossible: "Impossible", plausibleWrong: "Plausible wrong", duplicate: "Duplicate" };
  return <>
    <p>{result.timedOut ? "Time expired. " : ""}{result.passed ? "Stage cleared." : "This stage ended the climb."}
      {result.ropeSeconds > 0 && ` ${result.ropeSeconds} s of Rope banked.`}</p>
    <p>Earned altitude {metres(result.to)}</p>
    {result.entries.length > 0 && <ol className="daily-result">{result.entries.map((entry, index) =>
      <li key={index}>{entry.value} <strong>{labels[entry.classification]}</strong></li>)}</ol>}
    {question?.kind === "impossible" && <ul className="daily-result">{question.options.map((option) =>
      <li key={option.id}><strong>{option.text}</strong> {option.explanation}</li>)}</ul>}
    {question?.kind === "finalFive" && <>
      <p><strong>Truth key</strong></p>
      <ul className="daily-result">{question.statements.map((item) =>
        <li key={item.id}><strong>{item.text}</strong> {item.true ? "True" : "False"} — {item.explanation}</li>)}</ul>
    </>}
  </>;
}

export function SummitResult({ result, question, onContinue }: {
  result: StageResult; question?: Challenge; onContinue: () => void;
}) {
  const summit = result.stage === "finalFive";
  const [step, setStep] = useState(0);
  const view = summitRevealView(result, step);
  const labels = { correct: "Correct", incorrect: "Incorrect", impossible: "Impossible", plausibleWrong: "Plausible wrong", duplicate: "Duplicate" };
  const latest = view.visible.at(-1);
  if (view.summary) return <>
    <p role="status" className="sr-only">{result.timedOut ? "Time expired. " : ""}{result.passed ? "Stage cleared." : "This stage ended the climb."}
      {summit && result.score !== null ? ` Net score ${result.score}.` : ""}
      {!summit && result.ropeSeconds > 0 && ` ${result.ropeSeconds} s of Rope banked.`}</p>
    <Result result={result} question={question} />
    {summit && result.score !== null && <p>Net score {result.score}</p>}
    <button className="daily-primary" type="button" onClick={onContinue}>Continue</button>
  </>;
  return <>
    <p role="status">{view.revealed} of {view.total} revealed{latest &&
      <span className="sr-only">: {latest.value} {labels[latest.classification]}</span>}</p>
    {view.visible.length > 0 && <ol className="daily-result">{view.visible.map((entry, index) =>
      <li key={`${entry.id ?? entry.value}-${index}`}>{entry.value} <strong>{labels[entry.classification]}</strong>
        {entry.explanation ? ` ${entry.explanation}` : ""}</li>)}</ol>}
    <button type="button" className="daily-primary"
      onClick={() => setStep(advanceSummitReveal(step, view.total))}>{view.allRevealed ? "Show result" : summit ? "Reveal next statement" : "Reveal next entry"}</button>
  </>;
}

function recapDetail(row: RunSummaryRow) {
  const outcome = row.status === "passed" ? "Stage cleared"
    : row.status === "failed" ? "This stage ended the climb"
    : row.status === "notReached" ? "Not reached" : "Unresolved";
  return [
    outcome,
    row.timedOut && "Time expired",
    row.score !== null && `Score ${row.score}`,
    row.stage === "recall" && row.ropeSeconds > 0 && `${row.ropeSeconds} s of Rope banked`,
  ].filter((part): part is string => Boolean(part)).join(". ") + ".";
}

// Terminal fixture recap only: runSummary returns null for any non-complete
// state, so this renders nothing during active play, the delayed Summit
// reveal or an unfinished traversal/cinematic transition.
export function FixtureRecap({ state }: { state: CompleteRunState }) {
  const summary = runSummary(state);
  if (!summary) return null;
  return <>
    <h2>Run recap</h2>
    <ol className="daily-result">
      {summary.rows.map((row) => <li key={row.stage}>
        <strong>{row.label}</strong> {recapDetail(row)}
      </li>)}
    </ol>
  </>;
}

// Immediate Base Camp (production rules): one engine `answer` action per
// activation, captured synchronously; pending is reported separately and a
// lock is only ever announced through the resolved result after acceptance.
function ImmediateAnswerPanel({ question, onAnswer }: {
  question: Impossible;
  onAnswer: (option: string) => Promise<OperationOutcome>;
}) {
  const [pending, setPending] = useState<string>();
  const [notice, setNotice] = useState("");
  const captured = useRef(false);
  return <>
    <div className="daily-choices" role="group" aria-label="Answer options">
      {question.options.map((option) => <button key={option.id} type="button" disabled={pending !== undefined}
        onClick={() => {
          if (captured.current) return;
          captured.current = true;
          setPending(option.id);
          setNotice("");
          void onAnswer(option.id).then((outcome) => {
            if (outcome !== "accepted") {
              captured.current = false;
              setPending(undefined);
              setNotice("That answer was not saved. Please review the question and try again.");
            }
          });
        }}>{option.text}</button>)}
    </div>
    {pending && <p role="status">Sending answer…</p>}
    {notice && <p className="daily-notice" role="status">{notice}</p>}
  </>;
}

export function DailyFixtureGame({ mountain }: { mountain: DailyMountain }) {
  const engine = useMemo(() => createRunEngine(mountain, fixtureRules, fixtureValidator), [mountain]);
  return <DailyGame engine={engine} />;
}

export function DailyGame({ engine, startGuard, onStartBlocked }: {
  engine: RunEngine;
  startGuard?: () => boolean;
  onStartBlocked?: () => void;
}) {
  const { mountain, rules } = engine;
  const fixture = mountain.publication === "fixture";
  const { state, status, send, now, declined, rows, draftRev, pending, recover } = useDailyRun(engine);
  const [mode, setMode] = useState<Mode>("standard");
  const [skip, setSkip] = useState<string>();
  const request = state.phase === "visual" ? state.request : undefined;
  const succeeded = state.phase === "complete" && state.outcome === "succeeded";
  const altitude = state.phase === "intro" ? 0 : state.phase === "resolved" ? state.result.from : state.altitude;
  const challenge = state.phase === "active" ? engine.get(state.stage, state.challenge) : undefined;
  const visualDone = useCallback((id: string) => send({ type: "visualDone", id }), [send]);
  const opening = useOpening();
  const approaching = opening.departing && state.phase === "category" && state.stage === "impossible";
  const entry = state.phase === "intro" || approaching;
  let panel: ReactNode;
  if (status === "recovery") panel = <ScenePanel stage="impossible" title="Saved attempt needs review">
    <p>The saved attempt was removed. Reload to check the latest saved attempt before continuing.</p>
    <button className="daily-primary" type="button" onClick={() => { void recover(); }}>Reload saved attempt</button>
  </ScenePanel>;
  else if (status === "memory" && !fixture) panel = <ScenePanel stage="impossible" title="Saved attempt unavailable">
    <p>DailyPeak needs browser storage to keep your daily attempt and its deadline.</p>
  </ScenePanel>;
  else if (status === "incompatible") panel = <ScenePanel stage="impossible" title="Saved attempt unavailable">
    <p>{fixture ? "Choose another fixture date to test a fresh run." : "This saved attempt could not be restored."}</p>
  </ScenePanel>;
  else if (entry) panel = <ExpeditionTitle disabled={status === "loading"} leaving={approaching} begin={() => {
      if (startGuard && !startGuard()) { onStartBlocked?.(); return; }
      opening.begin();
      void send({ type: "start", mode: fixture ? mode : "standard" });
    }}>
      {fixture && <label className="daily-mode">Timing mode <select value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
        <option value="standard">Standard</option><option value="extended">Extended</option><option value="untimed">Untimed</option>
      </select></label>}
    </ExpeditionTitle>;
  else if (state.phase === "category") panel = <ScenePanel stage={state.stage} title="Choose your trail" focus>
    <div className="daily-choices">{challenges(mountain, state.stage).map((q) => <button key={q.id} type="button"
      onClick={() => { void send({ type: "choose", challenge: q.id }); }}>{q.category}</button>)}</div>
  </ScenePanel>;
  else if (state.phase === "countdown") panel = <ScenePanel stage={state.stage} title="Get ready" focus>
    <Timer key={state.opensAt} deadline={state.opensAt} now={now} countdown />
  </ScenePanel>;
  else if (state.phase === "active" && challenge?.kind === "impossible" && rules.base.interaction === "immediate") panel = <ScenePanel stage={state.stage} title={challenge.prompt} focus
    meta={<Timer key={state.deadline} deadline={state.deadline} now={now} />}>
    <ImmediateAnswerPanel key={state.challenge} question={challenge}
      onAnswer={(option) => send({ type: "answer", challenge: challenge.id, option })} />
  </ScenePanel>;
  else if (state.phase === "active" && challenge) panel = <ScenePanel stage={state.stage} title={challenge.prompt} focus
    meta={<Timer key={state.deadline} deadline={state.deadline} now={now} />}>
    <AnswerInput key={state.challenge} question={challenge} draft={state.draft} rows={rows} conflict={declined} pending={pending} draftRev={draftRev}
      cap={state.stage === "recall" ? rules.ridge?.cap ?? 0 : rules.summit?.cap ?? 0}
      change={(operation) => send({ type: "draftOp", challenge: challenge.id, operation })}
      chooseAndLock={(option, rev) => send({ type: "chooseAndLock", challenge: challenge.id, option, ...(rev ? { draftRev: rev } : {}) })}
      lock={(expected, lockRows, rev) => send({ type: "lockChecked", challenge: challenge.id, expected, ...(lockRows ? { rows: lockRows } : {}), ...(rev ? { draftRev: rev } : {}) })} />
  </ScenePanel>;
  else if (state.phase === "resolved") panel = <ScenePanel stage={state.result.stage} title="Stage result" focus>
    {(state.result.stage === "finalFive" || state.result.stage === "recall")
      ? <SummitResult key={`${state.result.challenge}-${state.result.lockedAt}`} result={state.result}
          question={engine.get(state.result.stage, state.result.challenge)!} onContinue={() => { void send({ type: "continue" }); }} />
      : <>
            {rules.base.interaction === "immediate" && state.result.stage === "impossible"
              ? <AnswerReveal question={engine.get(state.result.stage, state.result.challenge) as Impossible} result={state.result} />
              : <Result result={state.result} question={engine.get(state.result.stage, state.result.challenge)} />}
            <button className="daily-primary" type="button" onClick={() => { void send({ type: "continue" }); }}>Continue</button>
          </>}
  </ScenePanel>;
  else if (state.phase === "summitIntro") panel = <ScenePanel stage="finalFive" title="The Final Five" focus>
    <p>Select up to five statements you believe are true.</p>
    <button className="daily-primary" type="button" onClick={() => { void send({ type: "beginSummit" }); }}>Start Summit</button>
  </ScenePanel>;
  else if (state.phase === "visual") panel = <button type="button" className="reveal-skip daily-skip"
    onClick={() => setSkip(state.request.id)}>{state.request.kind === "reveal" ? "Skip reveal" : "Skip ascent"}</button>;
  else if (state.phase === "complete") panel = <ScenePanel stage={state.results.at(-1)?.stage ?? "impossible"}
    title={succeeded ? "Summit reached" : state.outcome === "abandoned" ? "Attempt expired" : "Climb complete"} focus>
    {!fixture && state.outcome === "failed" && state.results.at(-1)?.stage === "impossible" &&
      <AnswerReveal question={engine.get("impossible", state.results.at(-1)!.challenge) as Impossible} result={state.results.at(-1)!} />}
    <p>Earned altitude {metres(state.altitude)} · fictional metres</p>
    {fixture && <FixtureRecap state={state} />}
  </ScenePanel>;

  return <DailyShell daily={mountain} fixture={fixture} entry={entry} traversal={state.phase === "visual" || approaching} scene={<DailyMountainScene daily={mountain} altitude={altitude} request={request}
    succeeded={succeeded} skip={skip} onDone={visualDone} entry={entry} onArrival={approaching ? opening.arrive : undefined} />}>
    {panel}
    {approaching && <button autoFocus type="button" className="reveal-skip daily-skip" onClick={opening.arrive}>Skip approach</button>}
    {status === "memory" && fixture && <p className="daily-storage" role="status">Local storage is unavailable. Progress is kept for this tab only and is not shared between tabs.</p>}
  </DailyShell>;
}
