"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { LightingClock } from "./clock";
import type { Journey } from "./journeys";

export function usePlayback(clock: LightingClock, journey: Journey, playing: boolean, speed: number,
  loop: boolean, onEnd: () => void, animateAmbience: boolean,
  onFrame: (seconds: number, observed: number) => void, onSuspend: () => void) {
  const active = playing || animateAmbience;
  const config = useRef({ clock, journey, playing, speed, loop, onEnd, onFrame, onSuspend });
  useLayoutEffect(() => {
    config.current = { clock, journey, playing, speed, loop, onEnd, onFrame, onSuspend };
  }, [clock, journey, playing, speed, loop, onEnd, onFrame, onSuspend]);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let previous: number | undefined;

    const tick = (now: number) => {
      if (document.hidden) return;
      const observed = previous === undefined ? 0 : (now - previous) / 1000;
      previous = now;
      if (observed > 0) {
        const delta = Math.min(observed, 0.067);
        const current = config.current;
        const ended = current.playing && current.clock.advance(delta, current.speed, current.journey, current.loop);
        current.onFrame(delta, observed);
        if (ended) {
          current.playing = false;
          current.onEnd();
        }
      }
      frame = requestAnimationFrame(tick);
    };

    const syncVisibility = () => {
      cancelAnimationFrame(frame);
      previous = undefined;
      if (!document.hidden) frame = requestAnimationFrame(tick);
      else config.current.onSuspend();
    };
    document.addEventListener("visibilitychange", syncVisibility);
    syncVisibility();
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      cancelAnimationFrame(frame);
    };
  }, [active]);
}
