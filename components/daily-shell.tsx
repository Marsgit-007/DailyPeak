"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronsUp, Compass, MountainSnow } from "lucide-react";
import type { DailyIdentity, Stage } from "../game/daily";

const stageNames = { impossible: "Base Camp", recall: "Ridge", finalFive: "Summit" } as const;
const challengeNames = { impossible: "Impossible", recall: "Recall", finalFive: "The Final Five" } as const;

// Only a local Begin can start the shot. Restoring a category never replays it.
export function useOpening() {
  const [departing, setDeparting] = useState(false);
  const arrive = useCallback(() => setDeparting(false), []);
  return { departing, arrive, begin: () => setDeparting(!window.matchMedia("(prefers-reduced-motion: reduce)").matches) };
}

export function ExpeditionTitle({ begin, disabled, leaving, children, legacy }: {
  begin: () => void; disabled: boolean; leaving: boolean; children?: ReactNode; legacy?: boolean;
}) {
  const guide = useRef<HTMLDialogElement>(null);
  return <>
    <div className="expedition-title" inert={leaving}>
      <div className="summit-type">
        <svg aria-hidden="true" viewBox="0 0 156 38" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M0 31h48l16-15 8 7M60 34 83 7l13 17 6-5 11 12h43M75 17l7-2 3 5 4-4"/>
          <path fill="currentColor" stroke="none" d="m67 1 1.4 5.6L74 8l-5.6 1.4L67 15l-1.4-5.6L60 8l5.6-1.4Z"/>
        </svg>
        <h1>Daily<em>Peak</em></h1>
        <p>One mountain. Every day.</p>
      </div>
      <div className="trailhead">
        <button type="button" className="begin-ascent" disabled={disabled} onClick={begin}>
          <ChevronsUp aria-hidden="true" size={21} />Begin Ascent
        </button>
        <button type="button" className="field-guide" onClick={() => guide.current?.showModal()}>
          <Compass size={17} aria-hidden="true"/>How to Play
        </button>
      </div>
    </div>
    <dialog ref={guide} className="daily-panel guide" aria-labelledby="guide-heading">
      <h2 id="guide-heading">How to Play</h2>
      <p><strong>Base Camp</strong> · Choose a trail. After the countdown, tap one answer to lock it. A plausible miss still earns altitude. An impossible answer ends your climb.</p>
      {!legacy && <>
        <p><strong>Ridge</strong> · Enter up to ten guesses. Edit freely before Lock. Earn five net points to advance. Time saved can become Rope for the Summit.</p>
        <p><strong>Summit</strong> · Choose up to five true statements and press Lock. Three net points take you to the top.</p>
        <p>At Ridge and Summit, wrong answers cost a point. When time runs out your saved choices lock automatically.</p>
      </>}
      {children}
      <button className="daily-primary" type="button" onClick={() => guide.current?.close()}>Close</button>
    </dialog>
  </>;
}

export function DailyShell({ daily, children, scene, fixture, traversal, entry }: { daily: DailyIdentity; children: ReactNode; scene: ReactNode; fixture?: boolean; traversal?: boolean; entry?: boolean }) {
  return <main className={`lab daily-game${traversal ? " is-traversal" : ""}`}>
    {scene}
    {!traversal && !entry && <header className="daily-brand">
      <MountainSnow size={23} aria-hidden="true" />
      <div><p>DailyPeak</p><time dateTime={daily.date}>Daily Mountain · {daily.date}</time>
        {fixture && <span className="daily-fixture">Development fixture</span>}</div>
    </header>}
    {children}
  </main>;
}

export function ScenePanel({ stage, title, children, focus, meta }: { stage: Stage; title: string; children: ReactNode; focus?: boolean; meta?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focus) heading.current?.focus({ preventScroll: true }); }, [focus, stage, title]);
  return <section className={`daily-panel daily-panel--${stage}`} aria-labelledby="daily-heading">
    <div className="daily-panel-head">
      <p className="daily-stage"><MountainSnow size={18} aria-hidden="true"/>{stageNames[stage]} <span>· {challengeNames[stage]}</span></p>
      <h1 id="daily-heading" tabIndex={-1} ref={heading}>{title}</h1>
      {meta}
    </div>
    {stage === "recall" ? <div className="daily-panel-body">{children}</div> : children}
  </section>;
}
