"use client";

import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { challenges, normaliseAnswer, type Challenge, type DailyMountain } from "../game/daily";
import { fixtureRules, fixtureValidator } from "../game/fixture";
import { createRunEngine, type Mode, type RunAction, type RunEngine, type StageResult, type Submission } from "../game/run";
import { runSummary, type CompleteRunState, type RunSummaryRow } from "../game/run-summary";
import { advanceSummitReveal, summitRevealView } from "../game/summit-reveal";
import { Timer } from "./stage-timer";
import { DailyMountainScene } from "./daily-mountain-scene";
import { useDailyRun } from "./use-daily-run";
import { DailyShell, ScenePanel } from "./daily-shell";
import { metres } from "../environment/vertical-traversal";

// Only ordinary space and standard ASCII whitespace are trimmed from a draft
// entry. Invisible characters such as a byte order mark are preserved in the
// stored guess so lock-time matching can reject them rather than hiding them.
const trimAsciiWhitespace = (value: string) =>
  value.replace(/^[ \t\n\v\f\r]+/, "").replace(/[ \t\n\v\f\r]+$/, "");

function AnswerInput({ question, draft, cap, change, lock }: {
  question: Challenge; draft: Submission; cap: number; change: (submission: Submission) => void; lock: () => void;
}) {
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  function add(event: FormEvent) {
    event.preventDefault();
    const guess = trimAsciiWhitespace(text);
    if (draft.kind !== "recall" || !guess || draft.guesses.length >= cap) return;
    if (draft.guesses.some((existing) => normaliseAnswer(existing) === normaliseAnswer(guess))) {
      setHint("That guess is already on your list.");
      return;
    }
    change({ kind: "recall", guesses: [...draft.guesses, guess] });
    setText("");
    setHint("");
  }
  if (question.kind === "recall" && draft.kind === "recall") return <>
    <form className="daily-guess" onSubmit={add}>
      <input aria-label="Recall answer" value={text} maxLength={150} autoComplete="off" onChange={(event) => setText(event.target.value)} />
      <button type="submit" disabled={!trimAsciiWhitespace(text) || draft.guesses.length >= cap}>Add</button>
    </form>
    {hint && <p role="status">{hint}</p>}
    <ul className="daily-guesses" aria-label="Saved guesses">
      {draft.guesses.map((guess) => <li key={guess}><button type="button" aria-label={`Remove ${guess}`}
        onClick={() => change({ kind: "recall", guesses: draft.guesses.filter((item) => item !== guess) })}>{guess} ×</button></li>)}
    </ul>
    <button type="button" className="daily-primary" onClick={lock}>Submit saved guesses</button>
  </>;
  if (question.kind === "impossible" && draft.kind === "impossible") return <>
    <fieldset className="daily-choices">
      <legend className="sr-only">Choose one answer</legend>
      {question.options.map((item) => <label key={item.id}>
        <input type="radio" name="base-answer" checked={draft.option === item.id}
          onChange={() => change({ kind: "impossible", option: item.id })} />{item.text}
      </label>)}
    </fieldset>
    <button type="button" className="daily-primary" disabled={!draft.option} onClick={lock}>Lock answer</button>
  </>;
  if (question.kind === "finalFive" && draft.kind === "finalFive") return <>
    <div className="daily-choices" role="group" aria-label="Choose statements">
      {question.statements.map((item) => {
        const selected = draft.statements.includes(item.id);
        return <button key={item.id} type="button" aria-pressed={selected} disabled={!selected && draft.statements.length >= cap}
          onClick={() => change({ kind: "finalFive", statements: selected ? draft.statements.filter((id) => id !== item.id)
            : [...draft.statements, item.id] })}>{item.text}</button>;
      })}
    </div>
    <p role="status">{draft.statements.length} of {cap} selected</p>
    <button type="button" className="daily-primary" disabled={!draft.statements.length} onClick={lock}>Lock statements</button>
  </>;
  return null;
}

function FixtureOutcomes({ question, send }: { question: Challenge; send: (action: RunAction) => void }) {
  const fill = (submission: Submission) => send({ type: "draft", challenge: question.id, submission });
  if (question.kind === "finalFive") return null;
  return <div className="daily-simulation" aria-label="Development-only outcome samples">
    {question.kind === "impossible" ? question.options.map((option) => <button key={option.id} type="button"
      onClick={() => fill({ kind: "impossible", option: option.id })}>{{
        correct: "Correct sample", plausibleWrong: "Plausible wrong sample", impossible: "Impossible sample",
      }[option.classification]}</button>)
      : <>
        <button type="button" onClick={() => fill({ kind: "recall", guesses: question.answers.map((a) => a.text) })}>Perfect Recall sample</button>
        <button type="button" onClick={() => fill({ kind: "recall", guesses: [question.answers[0].text, "Granite", ...question.answers.slice(1, 7).map((a) => a.text)] })}>Recall sample with a slip</button>
        <button type="button" onClick={() => fill({ kind: "recall", guesses: [question.answers[0].text, "Granite", "Boulder"] })}>Failed Recall sample</button>
      </>}
  </div>;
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
  result: StageResult; question: Challenge; onContinue: () => void;
}) {
  const [step, setStep] = useState(0);
  const view = summitRevealView(result, step);
  const labels = { correct: "Correct", incorrect: "Incorrect", impossible: "Impossible", plausibleWrong: "Plausible wrong", duplicate: "Duplicate" };
  const latest = view.visible.at(-1);
  if (view.summary) return <>
    <p role="status" className="sr-only">{result.timedOut ? "Time expired. " : ""}{result.passed ? "Stage cleared." : "This stage ended the climb."}
      {result.score !== null ? ` Net score ${result.score}.` : ""}</p>
    <Result result={result} question={question} />
    {result.score !== null && <p>Net score {result.score}</p>}
    <button className="daily-primary" type="button" onClick={onContinue}>Continue</button>
  </>;
  return <>
    <p role="status">{view.revealed} of {view.total} revealed{latest &&
      <span className="sr-only">: {latest.value} {labels[latest.classification]}</span>}</p>
    {view.visible.length > 0 && <ol className="daily-result">{view.visible.map((entry, index) =>
      <li key={`${entry.id ?? entry.value}-${index}`}>{entry.value} <strong>{labels[entry.classification]}</strong>
        {entry.explanation ? ` ${entry.explanation}` : ""}</li>)}</ol>}
    <button type="button" className="daily-primary"
      onClick={() => setStep(advanceSummitReveal(step, view.total))}>{view.allRevealed ? "Show result" : "Reveal next statement"}</button>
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

export function DailyFixtureGame({ mountain }: { mountain: DailyMountain }) {
  const engine = useMemo(() => createRunEngine(mountain, fixtureRules, fixtureValidator), [mountain]);
  return <DailyGame engine={engine} />;
}

export function DailyGame({ engine }: { engine: RunEngine }) {
  const { mountain, rules } = engine;
  const fixture = mountain.publication === "fixture";
  const { state, status, send, now } = useDailyRun(engine);
  const [mode, setMode] = useState<Mode>("standard");
  const [skip, setSkip] = useState<string>();
  const request = state.phase === "visual" ? state.request : undefined;
  const succeeded = state.phase === "complete" && state.outcome === "succeeded";
  const altitude = state.phase === "intro" ? 0 : state.phase === "resolved" ? state.result.from : state.altitude;
  const challenge = state.phase === "active" ? engine.get(state.stage, state.challenge) : undefined;
  const visualDone = useCallback((id: string) => send({ type: "visualDone", id }), [send]);
  let panel: ReactNode;
  if (status === "incompatible") panel = <ScenePanel stage="impossible" title="Saved attempt unavailable">
    <p>{fixture ? "Choose another fixture date to test a fresh run." : "This saved attempt could not be restored."}</p>
  </ScenePanel>;
  else if (state.phase === "intro") panel = <ScenePanel stage="impossible" title="A mountain awaits">
    <p>{fixture ? "Take Snowball from Base Camp to the top of today’s fixture." : "Set out with Snowball from Base Camp."}</p>
    <label className="daily-mode">Timing mode <select value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
      <option value="standard">Standard</option><option value="extended">Extended</option><option value="untimed">Untimed</option>
    </select></label>
    <button className="daily-primary" type="button" disabled={status === "loading"} onClick={() => send({ type: "start", mode })}>Begin climb</button>
  </ScenePanel>;
  else if (state.phase === "category") panel = <ScenePanel stage={state.stage} title="Choose your trail" focus>
    <div className="daily-choices">{challenges(mountain, state.stage).map((q) => <button key={q.id} type="button"
      onClick={() => send({ type: "choose", challenge: q.id })}>{q.category}</button>)}</div>
  </ScenePanel>;
  else if (state.phase === "countdown") panel = <ScenePanel stage={state.stage} title="Get ready" focus>
    <Timer key={state.opensAt} deadline={state.opensAt} now={now} countdown />
  </ScenePanel>;
  else if (state.phase === "active" && challenge) panel = <ScenePanel stage={state.stage} title={challenge.prompt} focus>
    <Timer key={state.deadline} deadline={state.deadline} now={now} />
    <AnswerInput key={state.challenge} question={challenge} draft={state.draft}
      cap={state.stage === "recall" ? rules.ridge?.cap ?? 0 : rules.summit?.cap ?? 0}
      change={(submission) => send({ type: "draft", challenge: challenge.id, submission })}
      lock={() => send({ type: "lock", challenge: challenge.id })} />
    {fixture && <FixtureOutcomes question={challenge} send={send} />}
  </ScenePanel>;
  else if (state.phase === "resolved") panel = <ScenePanel stage={state.result.stage} title="Stage result" focus>
    {state.result.stage === "finalFive" && engine.get(state.result.stage, state.result.challenge)?.kind === "finalFive"
      ? <SummitResult key={`${state.result.challenge}-${state.result.lockedAt}`} result={state.result}
          question={engine.get(state.result.stage, state.result.challenge)!} onContinue={() => send({ type: "continue" })} />
      : <>
          <Result result={state.result} question={engine.get(state.result.stage, state.result.challenge)} />
          <button className="daily-primary" type="button" onClick={() => send({ type: "continue" })}>Continue</button>
        </>}
  </ScenePanel>;
  else if (state.phase === "summitIntro") panel = <ScenePanel stage="finalFive" title="The Final Five" focus>
    <p>Select up to five statements you believe are true.</p>
    <button className="daily-primary" type="button" onClick={() => send({ type: "beginSummit" })}>Start Summit</button>
  </ScenePanel>;
  else if (state.phase === "visual") panel = <div className="daily-transition">
    <p role="status">{state.request.kind === "reveal" ? "Above the clouds" : "On the move"}</p>
    <button type="button" onClick={() => setSkip(state.request.id)}>Skip transition</button>
  </div>;
  else if (state.phase === "complete") panel = <ScenePanel stage={state.results.at(-1)?.stage ?? "impossible"}
    title={succeeded ? "Summit reached" : state.outcome === "abandoned" ? "Attempt expired" : "Climb complete"} focus>
    <p>Earned altitude {metres(state.altitude)} · fictional metres</p>
    {fixture && <FixtureRecap state={state} />}
  </ScenePanel>;

  return <DailyShell daily={mountain} fixture={fixture} scene={<DailyMountainScene daily={mountain} altitude={altitude} request={request}
    succeeded={succeeded} skip={skip} onDone={visualDone} />}>
    {panel}
    {status === "memory" && <p className="daily-storage" role="status">Local storage is unavailable. Progress is kept for this tab only.</p>}
  </DailyShell>;
}
