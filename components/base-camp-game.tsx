"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { metres } from "../environment/vertical-traversal";
import { baseCampEngine, baseCampRules } from "../game/base-camp";
import type { BaseCampMountain, Impossible, ImpossibleClass } from "../game/daily";
import type { Mode, StageResult } from "../game/run";
import { readRun } from "../game/storage";
import { DailyMountainScene } from "./daily-mountain-scene";
import { DailyShell, ExpeditionTitle, ScenePanel, useOpening } from "./daily-shell";
import { Timer } from "./stage-timer";
import { useDailyRun } from "./use-daily-run";

const destinations = [baseCampRules.base.plausibleAltitude, baseCampRules.base.correctAltitude];
const classificationText: Record<ImpossibleClass, string> = {
  correct: "Correct", plausibleWrong: "Plausible wrong", impossible: "Impossible",
};

export function AnswerReveal({ question, result }: { question: Impossible; result: StageResult }) {
  const selection = result.submission.kind === "impossible" ? result.submission.option : null;
  const correct = result.entries[0]?.classification === "correct";
  return <>
    <p>{result.timedOut ? "Time expired. Your expedition ends at Base Camp with no altitude earned."
      : result.passed ? `${correct ? "Correct answer." : "A plausible wrong answer."} You earned ${metres(result.to - result.from)} and can continue to Ridge.`
      : "You chose the impossible answer. Your expedition ends at Base Camp with no altitude earned."}</p>
    <ul className="daily-result">
      {question.options.map((option) => <li key={option.id}>
        <strong>{option.text} · {classificationText[option.classification]}{option.id === selection ? " · Your answer" : ""}</strong>
        <br />{option.explanation}
      </li>)}
    </ul>
    <details>
      <summary>Sources</summary>
      <ul className="daily-result">{question.sources.map((source) => <li key={source.label}>
        {source.url ? <a href={source.url}>{source.label}</a> : source.label}
      </li>)}</ul>
    </details>
  </>;
}

export function BaseCampGame({ mountain, startGuard, onStartBlocked }: {
  mountain: BaseCampMountain;
  startGuard?: () => boolean;
  onStartBlocked?: () => void;
}) {
  const engine = useMemo(() => baseCampEngine(mountain), [mountain]);
  const { state, status, send, now, recover } = useDailyRun(engine);
  const [mode, setMode] = useState<Mode>("standard");
  const [pending, setPending] = useState<string>();
  const [skip, setSkip] = useState<string>();
  const captured = useRef(false);
  const finish = useCallback((id: string) => send({ type: "visualDone", id }), [send]);
  const request = state.phase === "visual" ? state.request : undefined;
  const altitude = state.phase === "intro" ? 0 : state.phase === "resolved" ? state.result.from : state.altitude;
  const result = state.phase === "resolved" ? state.result : state.phase === "complete" ? state.results.at(-1) : undefined;
  const question = mountain.stages.impossible.find(({ id }) => id === (state.phase === "active" ? state.challenge : result?.challenge));
  const fixture = mountain.publication === "fixture";
  const opening = useOpening();
  const approaching = opening.departing && state.phase === "category" && state.stage === "impossible";
  const entry = state.phase === "intro" || approaching;
  let panel: ReactNode;

  if (status === "recovery") {
    panel = <ScenePanel stage="impossible" title="Saved attempt needs review">
      <p>The saved attempt was removed. Reload to check the latest saved attempt before continuing.</p>
      <button className="daily-primary" type="button" onClick={() => { void recover(); }}>Reload saved attempt</button>
    </ScenePanel>;
  } else if (status === "incompatible" || status === "memory" && !fixture) {
    panel = <ScenePanel stage="impossible" title="Saved attempt unavailable">
      <p>{status === "memory" ? "DailyPeak needs browser storage to keep your daily attempt and its deadline."
        : "This Daily Mountain’s saved attempt could not be restored."}</p>
    </ScenePanel>;
  } else if (entry) {
    panel = <ExpeditionTitle legacy disabled={status === "loading"} leaving={approaching} begin={() => {
      if (startGuard && !startGuard()) { onStartBlocked?.(); return; }
      opening.begin();
      void send({ type: "start", mode: fixture ? mode : "standard" });
    }}>
      {fixture && <label className="daily-mode">Timing mode <select value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
        <option value="standard">Standard</option><option value="extended">Extended</option>
      </select></label>}
    </ExpeditionTitle>;
  } else if (state.phase === "category" && state.stage === "impossible") {
    panel = <ScenePanel stage="impossible" title="Choose your trail" focus>
      <div className="daily-choices">{mountain.stages.impossible.map((item) => <button key={item.id} type="button"
        onClick={() => send({ type: "choose", challenge: item.id })}>{item.category}</button>)}</div>
    </ScenePanel>;
  } else if (state.phase === "countdown") {
    panel = <ScenePanel stage="impossible" title="Get ready" focus>
      <Timer deadline={state.opensAt} now={now} countdown />
    </ScenePanel>;
  } else if (state.phase === "active" && question) {
    panel = <ScenePanel stage="impossible" title={question.prompt} focus
      meta={!pending && <Timer deadline={state.deadline} now={now} />}>
      <div className="daily-choices" role="group" aria-label="Answer options">{question.options.map((option) =>
        <button key={option.id} type="button" disabled={pending !== undefined} onClick={() => {
          if (captured.current) return;
          captured.current = true;
          setPending(option.id);
          // Pending is reported separately from success: the answer is only
          // ever announced through the resolved result after the engine has
          // accepted it, never as locked before acknowledgement.
          void send({ type: "answer", challenge: question.id, option: option.id }).then((outcome) => {
            if (outcome !== "accepted") {
              captured.current = false;
              setPending(undefined);
            }
          });
        }}>{option.text}</button>)}</div>
      {pending && <p role="status">Sending answer…</p>}
    </ScenePanel>;
  } else if (state.phase === "resolved" && question) {
    panel = <ScenePanel stage="impossible" title="The climb continues" focus>
      <AnswerReveal question={question} result={state.result} />
      <button className="daily-primary" type="button" onClick={() => send({ type: "continue" })}>Continue</button>
    </ScenePanel>;
  } else if (state.phase === "visual") {
    panel = <button type="button" className="reveal-skip daily-skip"
      onClick={() => setSkip(state.request.id)}>Skip ascent</button>;
  } else if (state.phase === "category" && state.stage === "recall") {
    panel = <ScenePanel stage="recall" title="You’ve reached Ridge" focus>
      <p>Earned altitude {metres(state.altitude)}. Ridge category selection will be available when Recall opens.</p>
    </ScenePanel>;
  } else if (state.phase === "complete") {
    panel = <ScenePanel stage="impossible" title={state.outcome === "abandoned" ? "Attempt expired" : "Expedition ended"} focus>
      {state.outcome === "failed" && question && result ? <AnswerReveal question={question} result={result} />
        : <p>You kept the altitude you earned. Final altitude {metres(state.altitude)}.</p>}
    </ScenePanel>;
  }

  return <DailyShell daily={mountain} fixture={fixture} entry={entry} traversal={state.phase === "visual" || approaching} scene={<DailyMountainScene daily={mountain} altitude={altitude}
    request={request} skip={skip} onDone={finish} succeeded={false} prepareDestinations={destinations} entry={entry} onArrival={approaching ? opening.arrive : undefined} />}>
    {panel}
    {approaching && <button autoFocus type="button" className="reveal-skip daily-skip" onClick={opening.arrive}>Skip approach</button>}
  </DailyShell>;
}

export function BaseCampEntry({ today, yesterday }: { today: BaseCampMountain; yesterday: BaseCampMountain }) {
  const [mountain, setMountain] = useState(today);
  useLayoutEffect(() => {
    try {
      const current = readRun(localStorage, baseCampEngine(today));
      if (!current || current.state.phase !== "intro") return;
      const previous = readRun(localStorage, baseCampEngine(yesterday))?.state;
      if (previous && previous.phase !== "intro" && previous.phase !== "complete" &&
        previous.expiresAt !== null && Date.now() < previous.expiresAt && previous.phase !== "category") setMountain(yesterday);
    } catch { /* The active run will report inaccessible storage. */ }
  }, [today, yesterday]);
  return <BaseCampGame key={mountain.id} mountain={mountain} />;
}
