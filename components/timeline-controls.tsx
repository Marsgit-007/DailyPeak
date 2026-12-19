"use client";

import { Clock3, Pause, Play, Repeat2, RotateCcw } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { formatTime, type LightingClock } from "../environment/clock";
import { journeys, type Journey, type JourneyId } from "../environment/journeys";
import { phaseAt } from "../environment/lighting";
import type { LightingMode } from "../environment/settings";
import { InspectorSection } from "./inspector-section";

export type TimelineControlsProps = {
  mode: LightingMode;
  journeyId: JourneyId | null;
  journey: Journey;
  clock: LightingClock;
  playing: boolean;
  speed: number;
  loop: boolean;
  setMode: (mode: LightingMode) => void;
  setJourney: (id: JourneyId | null) => void;
  setHour: (hour: number) => void;
  togglePlaying: () => void;
  restart: () => void;
  setSpeed: (speed: number) => void;
  setLoop: (loop: boolean) => void;
};

export function TimelineControls({
  mode, journeyId, journey, clock, playing, speed, loop, setMode, setJourney, setHour,
  togglePlaying, restart, setSpeed, setLoop,
  hidden,
}: TimelineControlsProps & { hidden: boolean }) {
  const initial = clock.getFrame().hour;
  const input = useRef<HTMLInputElement>(null);
  const readout = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (mode !== "automatic" || hidden) return;
    const slider = input.current!;
    let visible = true;
    let last = -1;
    const sync = ({ hour, elapsed }: ReturnType<LightingClock["getFrame"]>, animated: boolean) => {
      if (animated && (!visible || (elapsed > last && elapsed - last < 0.10))) return;
      last = elapsed;
      const minute = String(Math.round(hour * 60));
      const description = `${formatTime(hour)} · ${phaseAt(hour)}`;
      if (slider.value !== minute) slider.value = minute;
      if (slider.getAttribute("aria-valuetext") !== description) {
        slider.setAttribute("aria-valuetext", description);
        readout.current!.textContent = description;
      }
      const fill = `${((hour - journey.start) / (journey.end - journey.start) * 100).toFixed(1)}%`;
      if (slider.style.getPropertyValue("--fill") !== fill) slider.style.setProperty("--fill", fill);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) sync(clock.getFrame(), false);
    });
    observer.observe(slider);
    const unsubscribe = clock.subscribe(sync);
    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [clock, journey, mode, hidden]);

  return (
    <InspectorSection title="Lighting timeline" icon={Clock3} initiallyOpen>
      <div className="mode-picker" role="group" aria-label="Lighting mode">
        <button type="button" aria-pressed={mode === "automatic"} onClick={() => setMode("automatic")}>Automatic</button>
        <button type="button" aria-pressed={mode === "manual"} onClick={() => setMode("manual")}>Manual</button>
      </div>
      {mode === "automatic" ? <>
        <div className="journey-picker">
          <label htmlFor="journey">Lighting journey</label>
          <select id="journey" value={journeyId ?? ""} onChange={(event) => setJourney((event.target.value || null) as JourneyId | null)}>
            <option value="">Match environmental journey</option>
            <optgroup label="Lighting-only presets">
              {(Object.keys(journeys) as JourneyId[]).filter((id) => id !== "fullDay").map((id) =>
                <option key={id} value={id}>{journeys[id].name}</option>)}
            </optgroup>
            <optgroup label="Clock">
              <option value="fullDay">Full day</option>
            </optgroup>
          </select>
        </div>
        <div className="slider time-slider">
          <div className="value-row">
            <label htmlFor="time-of-day">Time of day</label>
            <span ref={readout} aria-hidden="true">{formatTime(initial)} · {phaseAt(initial)}</span>
          </div>
          <input ref={input} id="time-of-day" type="range" min={Math.round(journey.start * 60)} max={Math.round(journey.end * 60)}
            defaultValue={Math.round(initial * 60)} aria-valuetext={`${formatTime(initial)} · ${phaseAt(initial)}`}
            onChange={(event) => setHour(event.currentTarget.valueAsNumber / 60)} />
        </div>
        <div className="transport">
          <button type="button" className="transport-play" onClick={togglePlaying}>
            {playing ? <Pause size={13} /> : <Play size={13} />}{playing ? "Pause" : "Play"}
          </button>
          <button type="button" aria-label="Restart journey" title="Restart journey" onClick={restart}><RotateCcw size={14} /></button>
          <button type="button" aria-label="Loop preview" title="Loop preview · reverse at journey endpoints"
            aria-pressed={loop} onClick={() => setLoop(!loop)}><Repeat2 size={16} /></button>
          <select className="playback-speed" aria-label="Playback speed" value={speed}
            onChange={(event) => setSpeed(Number(event.target.value))}>
            <option value={0.5}>0.5×</option><option value={1}>1×</option>
            <option value={2}>2×</option><option value={4}>4×</option>
          </select>
        </div>
      </> : <p className="timeline-note">Manual adjustments hold the lighting still.</p>}
    </InspectorSection>
  );
}
