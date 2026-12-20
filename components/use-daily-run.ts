"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RunAction, RunEngine } from "../game/run";
import { applyRun, emptyRun, readRun, runKey, writeRun } from "../game/storage";
import { deadlineClock } from "../game/timer";

export function useDailyRun(engine: RunEngine) {
  const current = useRef(emptyRun(engine));
  const [saved, setSaved] = useState(current.current);
  const [status, setStatus] = useState<"loading" | "ready" | "memory" | "incompatible">("loading");
  const inaccessible = useRef(false);
  const [now] = useState(() => deadlineClock(Date.now, () => performance.now()));
  const adopt = useCallback((next: typeof saved) => {
    current.current = next;
    setSaved(next);
  }, []);

  const send = useCallback((input: RunAction) => {
    const requestedAt = now();
    const commit = () => {
      if (input.type === "present" && document.hidden) return;
      let base = current.current;
      if (!inaccessible.current) {
        try {
          const stored = readRun(localStorage, engine);
          if (!stored) { setStatus("incompatible"); return; }
          if (stored.journal.entries.length > 0) base = stored;
        } catch {
          inaccessible.current = true;
          setStatus("memory");
        }
      }
      if (inaccessible.current && engine.mountain.publication === "published") return;
      const next = applyRun(engine, base, input, input.type === "answer" ? requestedAt : now()).saved;
      if (next !== base && !inaccessible.current) {
        try { writeRun(localStorage, engine, next); }
        catch {
          inaccessible.current = true;
          setStatus("memory");
          if (engine.mountain.publication === "published") return;
        }
      }
      if (next !== base || JSON.stringify(base.journal) !== JSON.stringify(current.current.journal)) adopt(next);
    };
    if (navigator.locks) void navigator.locks.request(runKey(engine), commit);
    else commit();
  }, [adopt, engine, now]);

  useEffect(() => {
    function restore() {
      try {
        const local = readRun(localStorage, engine);
        if (!local) { setStatus("incompatible"); return; }
        adopt(local);
        setStatus("ready");
        send({ type: "tick" });
      } catch {
        inaccessible.current = true;
        setStatus("memory");
      }
    }
    restore();
    const changed = (event: StorageEvent) => { if (event.key === runKey(engine) && event.newValue !== null) restore(); };
    const reconcile = () => { if (!document.hidden) send({ type: "tick" }); };
    window.addEventListener("storage", changed);
    document.addEventListener("visibilitychange", reconcile);
    window.addEventListener("pageshow", reconcile);
    return () => {
      window.removeEventListener("storage", changed);
      document.removeEventListener("visibilitychange", reconcile);
      window.removeEventListener("pageshow", reconcile);
    };
  }, [adopt, engine, send]);

  const state = saved.state;
  const opensAt = state.phase === "countdown" && state.stage === "impossible" && engine.rules.base.interaction === "immediate"
    ? state.opensAt : undefined;
  useEffect(() => {
    if (opensAt === undefined || status !== "ready" && status !== "memory") return;
    let frame = 0;
    function present() {
      if (document.hidden) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => send({ type: "present" }));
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
    if (status === "loading" || status === "incompatible" || state.phase === "intro" || state.phase === "complete") return;
    const deadline = state.phase === "countdown" && opensAt === undefined ? state.opensAt
      : state.phase === "active" ? state.deadline : null;
    const alreadyDecided = state.phase === "resolved" && (state.result.stage === "finalFive" || !state.result.passed) ||
      state.phase === "visual" && (state.request.kind === "reveal" || !state.results.at(-1)?.passed);
    const due = Math.min(deadline ?? Infinity, (!alreadyDecided ? state.expiresAt : null) ?? Infinity);
    if (!Number.isFinite(due)) return;
    const timer = window.setTimeout(() => send({ type: "tick" }), Math.max(1, due - now() + 1));
    return () => clearTimeout(timer);
  }, [now, opensAt, send, state, status]);

  return { state, status, send, now };
}
