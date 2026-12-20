"use client";

import { Mountain } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { kineticPresets, parseOutcomes } from "../environment/kinetic-ascent";
import { altitudeZones, metres, traversalScrollPresets, traversalWorld, unit,
  type TraversalOptions, type TraversalScrollPreset, type VerticalTraversal } from "../environment/vertical-traversal";
import type { WeatherRuntime } from "../environment/weather";
import { terrainCacheLimit, type TraversalTerrain } from "../environment/vertical-terrain";
import { CameraSelect, CameraSlider } from "./cinematic-controls";
import { InspectorSection } from "./inspector-section";

const sliders = [
  ["velocity", "Ascent speed limit", 6, 48, 1, "% height/s"],
  ["acceleration", "Ascent acceleration", 5, 80, 1, "% height/s²"],
  ["deceleration", "Deceleration", 10, 95, 1, "% height/s²"],
  ["momentum", "Momentum strength", 1, 1.7, .02, "×"],
  ["scroll", "Terrain scrolling intensity", 65, 160, 1, "%"],
  ["cloud", "Cloud traversal intensity", 0, 100, 1, "%"],
  ["interval", "Answer reveal interval", 140, 1000, 20, "ms"],
  ["impossibleCorrect", "Impossible correct destination", 0, 1750, 25, "m"],
  ["impossiblePlausible", "Impossible plausible destination", 0, 600, 25, "m"],
  ["recallStart", "Recall starting altitude", 0, 9200, 25, "m"],
  ["gain", "Recall gain", 50, 1500, 25, "m"],
  ["loss", "Recall loss", 0, 1200, 25, "m"],
  ["finalStart", "Final Five starting altitude", 4000, 9500, 25, "m"],
  ["finalGain", "Final Five gain", 50, 1200, 10, "m"],
] as const;

export type TraversalControlsProps = {
  active: boolean; hidden: boolean; traversal: VerticalTraversal; options: TraversalOptions;
  activate: (value: boolean) => void; clean: () => void;
  update: <K extends keyof TraversalOptions>(key: K, value: TraversalOptions[K]) => void;
};

export function VerticalTraversalControls({ active, hidden, traversal, options, activate, clean, update }: TraversalControlsProps) {
  const [sequence, setSequence] = useState(kineticPresets["Ten correct"]);
  const [cleanPlayback, setCleanPlayback] = useState(false);
  const getElevation = () => Math.round(traversal.getFrame().earned);
  const earned = useSyncExternalStore(hidden || !active ? () => () => {} : traversal.subscribe, getElevation, () => 0);
  const answers = parseOutcomes(sequence);
  const jump = (altitude: number) => { activate(true); traversal.jump(altitude); };
  const run = (start: number, steps: Parameters<VerticalTraversal["run"]>[1]) => {
    activate(true);
    traversal.run(start, steps);
    if (cleanPlayback) clean();
  };
  const recall = (length: number) => run(options.recallStart, Array.from({ length }, () => ({
    delta: options.gain, outcome: "correct",
  })));
  return <InspectorSection title="Vertical Traversal" icon={Mountain}>
    <div className="cinematic-actions">
      <button type="button" aria-pressed={active} onClick={() => activate(!active)}>{active ? "Return to mountain artwork" : "Enter vertical traversal"}</button>
      <button type="button" onClick={clean}>Clean traversal preview</button>
    </div>
    <CameraSelect id="traversal-scroll-preset" label="Visual scrolling velocity" value={options.scrollPreset}
      change={(value) => update("scrollPreset", value as TraversalScrollPreset)}>
      {Object.entries(traversalScrollPresets).map(([preset, displacement]) =>
        <option key={preset} value={preset}>{preset} · {displacement} px/frame</option>)}
    </CameraSelect>
    <p className="cinematic-readout">Peak reference at 60 Hz on a 900 px-tall viewport with default settings.</p>
    <div className="cinematic-actions" role="group" aria-label="Traversal art previews">
      <button type="button" onClick={() => run(0, [{ delta: options.impossiblePlausible }])}>Short ascent</button>
      <button type="button" onClick={() => recall(5)}>Long ascent</button>
      <button type="button" onClick={() => recall(10)}>Ten-correct ascent</button>
      <button type="button" onClick={() => run(4600, Array.from({ length: 3 }, () => ({
        delta: -options.loss, outcome: "incorrect",
      })))}>Descent and arrival</button>
    </div>
    <label className="parallax-control"><span>Hide controls during previews</span>
      <input type="checkbox" role="switch" checked={cleanPlayback} onChange={(event) => setCleanPlayback(event.currentTarget.checked)} />
    </label>
    <CameraSlider id="traversal-altitude" label="Manual altitude" min={0} max={traversalWorld.maximum} value={earned}
      description={metres(earned)} change={jump} />
    <CameraSelect id="traversal-zone" label="Jump to an altitude zone" value="" change={(value) => { if (value) jump(Number(value)); }}>
      <option value="">Choose zone</option>
      {altitudeZones.map(({ from, name }) => {
        const preview = from === 0 ? 0 : from + traversalWorld.blend + 55;
        return <option key={from} value={preview}>{name} · {metres(preview)}</option>;
      })}
    </CameraSelect>
    <div className="cinematic-actions" role="group" aria-label="Stage 1 Impossible">
      <button type="button" onClick={() => run(0, [{ delta: options.impossibleCorrect, outcome: "correct" }])}>Impossible · correct</button>
      <button type="button" onClick={() => run(0, [{ delta: options.impossiblePlausible }])}>Impossible · plausible</button>
      <button type="button" onClick={() => run(0, [{ delta: 0 }])}>Impossible · no ascent</button>
    </div>
    <CameraSelect id="traversal-recall" label="Stage 2 Recall sequence" value={sequence} change={setSequence}>
      {!Object.values(kineticPresets).includes(sequence) && <option value={sequence}>Custom sequence</option>}
      {Object.entries(kineticPresets).map(([name, outcome]) => <option key={name} value={outcome}>{name}</option>)}
      <option value="III">Three incorrect · descent</option>
    </CameraSelect>
    <div className="seed-field">
      <label htmlFor="traversal-outcomes">Ordered outcomes (C, I, D)</label>
      <input id="traversal-outcomes" value={sequence} maxLength={30} spellCheck={false} aria-invalid={!answers}
        onChange={(event) => setSequence(event.currentTarget.value)} />
    </div>
    <div className="cinematic-actions">
      <button type="button" disabled={!answers} onClick={() => answers && run(options.recallStart, answers.map((outcome) => ({
        delta: outcome === "correct" ? options.gain : outcome === "incorrect" ? -options.loss : 0, outcome,
      })))}>Play Recall sequence</button>
      <button type="button" onClick={() => run(options.finalStart, Array.from({ length: 5 }, () => ({
        delta: options.finalGain, outcome: "correct",
      })))}>Play Final Five</button>
      <button type="button" onClick={() => run(0, Array.from({ length: 10 }, () => ({
        delta: traversalWorld.maximum / 10, outcome: "correct",
      })))}>Full 0–10,000 m ascent</button>
      <button type="button" onClick={() => { activate(true); traversal.replay(); if (cleanPlayback) clean(); }}>Replay traversal</button>
      <button type="button" onClick={() => jump(0)}>Reset to tent</button>
    </div>
    <div className="slider-grid">
      {sliders.map(([key, label, min, max, step, units]) => <CameraSlider key={key} id={`traversal-${key}`} label={label}
        min={min} max={max} step={step} value={options[key]} description={`${options[key]} ${units}`} change={(value) => update(key, value)} />)}
    </div>
    {([["goat", "Show mountain goat"], ["indicator", "Altitude scale"], ["diagnostics", "Performance overlay"]] as const).map(([key, label]) =>
      <label key={key} className="parallax-control"><span>{label}</span>
        <input type="checkbox" role="switch" checked={options[key]} onChange={(event) => update(key, event.currentTarget.checked)} />
      </label>)}
  </InspectorSection>;
}

export function TraversalPerformance({ traversal, weather, terrain }:
  { traversal: VerticalTraversal; weather: WeatherRuntime; terrain: TraversalTerrain }) {
  const [sample, setSample] = useState(() => ({
    fps: 0, average: 0, p95: 0, missed: 0, velocity: 0, sections: 0, particles: 0, cache: terrain.stats(),
  }));
  useEffect(() => {
    const read = () => {
      if (document.hidden) return;
      const { fps, p95, median, samples } = weather.timing.snapshot();
      const { rain, snow, leaves } = weather.getReport().counts;
      setSample({
        fps: weather.getFrame().fps, average: fps > 0 ? 1000 / fps : 0, p95,
        missed: samples.filter((time) => time > Math.max(10, median * 1.5)).length,
        velocity: traversal.getFrame().velocity, sections: traversal.terrainSections, particles: rain + snow + leaves,
        cache: terrain.stats(),
      });
    };
    read();
    const timer = window.setInterval(read, 400);
    return () => window.clearInterval(timer);
  }, [terrain, traversal, weather]);
  return <dl className="traversal-performance" aria-label="Traversal performance" data-lab-ui>
    <div><dt>FPS</dt><dd>{sample.fps.toFixed(1)}</dd></div>
    <div><dt>Average frame</dt><dd>{sample.average.toFixed(1)} ms</dd></div>
    <div><dt>95th percentile</dt><dd>{sample.p95.toFixed(1)} ms</dd></div>
    <div><dt>Long frames</dt><dd>{sample.missed}</dd></div>
    <div><dt>Camera velocity</dt><dd>{Math.round(sample.velocity)} m/s</dd></div>
    <div><dt>Terrain sections</dt><dd>{sample.sections}</dd></div>
    <div><dt>Active particles</dt><dd>{sample.particles}</dd></div>
    <div><dt>Cached sections</dt><dd>{sample.cache.cached}/{terrainCacheLimit}</dd></div>
    <div><dt>Idle preparation</dt><dd>{sample.cache.prepared} · {sample.cache.preparationMs.toFixed(1)} ms</dd></div>
    <div><dt>Generated on demand</dt><dd>{sample.cache.onDemand}</dd></div>
  </dl>;
}

export function TraversalOverlay({ traversal, indicator }: { traversal: VerticalTraversal; indicator: boolean }) {
  const scale = useRef<HTMLElement>(null);
  const marker = useRef<HTMLElement>(null);
  const reading = useRef<HTMLElement>(null);
  const name = useRef<HTMLElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const noticeAltitude = useRef<HTMLElement>(null);
  const noticeName = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    let lastAltitude = NaN;
    let lastRead = -Infinity;
    let lastEarned = NaN;
    let lastZone = -1;
    let lastNotice = "";
    let lastNoticeEntry = NaN;
    let lastNoticeZone = -1;
    return traversal.subscribe(({ altitude, earned, zone, entry, notice: remaining, running }) => {
      if (scale.current && marker.current && reading.current && name.current) {
        const moved = altitude !== lastAltitude;
        if (moved) marker.current.style.transform = `translateY(${(100 - altitude * 100 / traversalWorld.maximum).toFixed(3)}%)`;
        const now = performance.now();
        if (zone !== lastZone || earned !== lastEarned || (moved && (!running || now - lastRead >= 100))) {
          const label = metres(altitude);
          const zoneName = altitudeZones[zone].name;
          if (reading.current.textContent !== label) {
            reading.current.textContent = label;
            scale.current.setAttribute("aria-valuenow", String(Math.round(altitude)));
          }
          if (name.current.textContent !== zoneName) name.current.textContent = zoneName;
          scale.current.setAttribute("aria-valuetext", `${label}, ${zoneName}, target ${metres(earned)}, fictional altitude`);
          lastZone = zone;
          lastEarned = earned;
          lastRead = now;
        }
        lastAltitude = altitude;
      }
      if (notice.current && noticeAltitude.current && noticeName.current) {
        const opacity = unit((1.65 - remaining) / .22) * unit(remaining / .40);
        const alpha = opacity.toFixed(2);
        if (lastNotice !== alpha) { notice.current.style.opacity = alpha; lastNotice = alpha; }
        if (remaining > 0 && (lastNoticeEntry !== entry || lastNoticeZone !== zone)) {
          noticeAltitude.current.textContent = metres(entry);
          noticeName.current.textContent = altitudeZones[zone].name;
          lastNoticeEntry = entry;
          lastNoticeZone = zone;
        }
      }
    });
  }, [indicator, traversal]);
  return <>
    {indicator && <aside className="altitude-scale traversal-altitude" ref={scale} role="meter" aria-label="Traversal altitude in fictional metres"
      aria-valuemin={0} aria-valuemax={traversalWorld.maximum} aria-valuenow={0}>
      <div className="altitude-track">
        {altitudeZones.map(({ from }) => <i key={from} className="traversal-boundary" style={{ top: `${100 - from * 100 / traversalWorld.maximum}%` }} />)}
        <span ref={marker} className="altitude-travel" aria-hidden="true"><i /></span>
      </div>
      <small><span ref={reading} /><span ref={name} /></small>
    </aside>}
    <div className="traversal-discovery" ref={notice} aria-hidden="true">
      <span ref={noticeAltitude} /><strong ref={noticeName} />
    </div>
  </>;
}
