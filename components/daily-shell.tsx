"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { MountainSnow } from "lucide-react";
import type { DailyIdentity, Stage } from "../game/daily";

const stageNames = { impossible: "Base Camp", recall: "Ridge", finalFive: "Summit" } as const;
const challengeNames = { impossible: "Impossible", recall: "Recall", finalFive: "The Final Five" } as const;

export function DailyShell({ daily, children, scene, fixture, traversal }: { daily: DailyIdentity; children: ReactNode; scene: ReactNode; fixture?: boolean; traversal?: boolean }) {
  return <main className={`lab daily-game${traversal ? " is-traversal" : ""}`}>
    {scene}
    {!traversal && <header className="daily-brand">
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
      <p className="daily-stage">{stageNames[stage]} <span>· {challengeNames[stage]}</span></p>
      <h1 id="daily-heading" tabIndex={-1} ref={heading}>{title}</h1>
      {meta}
    </div>
    {stage === "recall" ? <div className="daily-panel-body">{children}</div> : children}
  </section>;
}
