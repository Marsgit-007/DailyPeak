"use client";

import { useEffect, useState } from "react";
import { remainingMs } from "../game/timer";

export function Timer({ deadline, now, countdown = false }: { deadline: number | null; now: () => number; countdown?: boolean }) {
  const [seconds, setSeconds] = useState(() => Math.ceil((remainingMs(deadline, now()) ?? 0) / 1000));
  useEffect(() => {
    if (deadline === null) return;
    const sync = () => setSeconds(Math.ceil((remainingMs(deadline, now()) ?? 0) / 1000));
    sync();
    const timeout = window.setInterval(sync, 150);
    document.addEventListener("visibilitychange", sync);
    return () => { clearInterval(timeout); document.removeEventListener("visibilitychange", sync); };
  }, [deadline, now]);
  if (deadline === null) return null;
  return <p className="daily-timer" role="timer" aria-label={countdown ? "Countdown" : "Time remaining"}>
    {countdown && seconds === 0 ? "Ready" : `${seconds} s`}
  </p>;
}
