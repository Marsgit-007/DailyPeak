"use client";

import { Activity, CloudFog } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { intensityPresets, weatherPresets, type FogSettings, type WeatherTest } from "../environment/weather";
import { InspectorSection } from "./inspector-section";
import type { WeatherControlsProps } from "./weather-controls";
import { qualityName } from "../environment/frame-timing";

export function PercentField({ id, label, value, set }: {
  id: string; label: string; value: number; set: (value: number) => void;
}) {
  return <div className="slider">
    <div className="value-row"><label htmlFor={id}>{label}</label><span aria-hidden="true">{value}%</span></div>
    <input id={id} type="range" min="0" max="100" value={value} aria-valuetext={`${value}%`}
      style={{ "--fill": `${value}%` } as CSSProperties} onChange={(event) => set(event.currentTarget.valueAsNumber)} />
  </div>;
}

const testButtons: readonly [WeatherTest, string][] = [
  ["rain", "Trigger rainfall"], ["snow", "Trigger snowfall"], ["gust", "Trigger wind gust"],
  ["wildlife", "Trigger bird flock"], ["leaves", "Trigger falling leaves"], ["valley", "Trigger valley fog"],
  ["clouds", "Trigger cloud formation"], ["clear", "Clear all effects"],
];

export function EnvironmentDiagnostics({ options, weather, update, runTest, reduced, clockPlaying, ambienceRunning, lightingMode, hidden }:
  WeatherControlsProps & { hidden: boolean }) {
  const [open, setOpen] = useState(false);
  const [sample, setSample] = useState(() => ({
    frame: weather.getFrame(), report: weather.getReport(), timing: weather.timing.snapshot(), dpr: 1, suspended: false,
  }));
  useEffect(() => {
    if (!open || hidden) return;
    const read = () => setSample({ frame: weather.getFrame(), report: weather.getReport(),
      timing: weather.timing.snapshot(), dpr: window.devicePixelRatio || 1, suspended: document.hidden });
    read();
    const timer = window.setInterval(() => { if (!document.hidden) read(); }, 400);
    document.addEventListener("visibilitychange", read);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [open, hidden, weather]);
  const { frame, report, timing, dpr, suspended } = sample;
  const degrees = Math.round((Math.atan2(frame.windY, frame.windX) * 180 / Math.PI + 360) % 360) % 360;
  const wind = Math.round(Math.hypot(frame.windX, frame.windY) * 100);
  const pct = (value: number) => `${Math.round(value * 100)}%`;
  const graph = timing.samples.map((ms, index) =>
    `${(index * 3).toFixed(1)},${(62 - Math.min(ms, 62)).toFixed(1)}`).join(" ");
  const profiling = [
    ["lighting", "Update lighting"], ["particles", "Draw precipitation"],
    ["cameraFog", "Draw camera fog"], ["vegetation", "Animate vegetation"],
  ] as const;
  return <InspectorSection title="Diagnostics & test effects" icon={Activity} onToggle={setOpen}>
    <dl className="weather-diagnostics" data-weather-diagnostics>
      <div><dt>Weather</dt><dd>{options.automatic ? "Journey track" : weatherPresets[options.preset].name}</dd></div>
      <div><dt>Active effects</dt><dd>{report.active.join(", ") || "None"}</dd></div>
      <div><dt>Wind</dt><dd>{wind}% · {degrees}°</dd></div>
      <div><dt>In-frame particles</dt><dd>{report.counts.rain} rain · {report.counts.snow} snow · {report.counts.leaves} leaves</dd></div>
      <div><dt>Wildlife in frame</dt><dd>{report.counts.wildlife} birds</dd></div>
      <div><dt>Weather mix</dt><dd>{pct(frame.state.cover)} clouds · {pct(frame.state.fog)} valley mist · {pct(frame.state.rain)} rain · {pct(frame.state.snow)} snow</dd></div>
      <div><dt>Near-camera opacity</dt><dd>{pct(report.coverage)}</dd></div>
      <div><dt>Ambient animation</dt><dd>{suspended ? "Tab suspended" : reduced ? "Still preview" : ambienceRunning ? "Running" : "Idle"}</dd></div>
      <div><dt>Environmental clock</dt><dd>{suspended ? "Tab suspended" : clockPlaying ? "Playing" : "Paused"}</dd></div>
      <div><dt>Reduced motion</dt><dd>{reduced ? "On" : "Off"}</dd></div>
      <div><dt>Rendering</dt><dd>{qualityName[frame.quality]} · {reduced || suspended || !report.paintFps ? "—" :
        `${Math.round(report.paintFps)} artwork FPS · ${Math.round(timing.fps)} callbacks/s`}</dd></div>
      <div><dt>Frame time</dt><dd>{timing.median ? `${timing.median.toFixed(1)} ms median · ${timing.p95.toFixed(1)} ms p95` : "—"}</dd></div>
      <div><dt>Missed 60 Hz slots</dt><dd>{timing.dropped} in {timing.samples.length} samples</dd></div>
      <div><dt>Render systems</dt><dd>{report.systems ?? "SVG terrain"}</dd></div>
      <div><dt>Device pixel ratio</dt><dd>{dpr.toFixed(2)}×</dd></div>
      <div><dt>Mode</dt><dd>Weather {options.automatic ? "automatic" : "manual"} · Lighting {lightingMode}</dd></div>
    </dl>
    <svg className="frame-time-graph" viewBox="0 0 357 65" role="img" aria-label="Recent frame times in milliseconds">
      <path d="M0 45.3 H357 M0 28.7 H357" fill="none" stroke="currentColor" opacity=".24" strokeDasharray="4 4" />
      <polyline points={graph} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
    <p className="timeline-note frame-time-key">16.7 ms and 33.3 ms guides</p>
    <div className="effect-grid">
      {profiling.map(([key, label]) => <label className="parallax-control" key={key}>
        <span>{label}</span><input type="checkbox" role="switch" checked={options.profiling[key]}
          onChange={(event) => update("profiling", { ...options.profiling, [key]: event.target.checked })} />
      </label>)}
    </div>
    <div className="effect-actions">
      {testButtons.map(([kind, label]) => <button key={kind} type="button" onClick={() => runTest(kind)}>{label}</button>)}
    </div>
  </InspectorSection>;
}

export function CameraFogControls({ options, weather, update, runTest }:
  Pick<WeatherControlsProps, "options" | "weather" | "update" | "runTest">) {
  const fog = options.fogLayers;
  const setFog = <K extends keyof FogSettings>(key: K, value: FogSettings[K]) => update("fogLayers", { ...fog, [key]: value });
  const inherited = weather.getFrame().input.fog;
  const sliders = [
    ["distant", "Distant atmospheric haze", fog.distant], ["foreground", "Foreground fog intensity", fog.foreground ?? Math.round(inherited * 36)],
    ["near", "Near-camera fog density", fog.near ?? Math.round(inherited * 22)], ["scale", "Fog bank scale", fog.scale],
    ["speed", "Fog movement speed", fog.speed], ["turbulence", "Fog turbulence", fog.turbulence],
    ["coverage", "Fog coverage", fog.coverage], ["lighting", "Fog lighting influence", fog.lighting],
  ] as const;
  return <InspectorSection title="Spatial fog" icon={CloudFog}>
    <label className="parallax-control"><span>Near-camera fog</span>
      <input type="checkbox" role="switch" checked={fog.nearEnabled}
        onChange={(event) => setFog("nearEnabled", event.currentTarget.checked)} />
    </label>
    <div className="slider-grid">
      {sliders.map(([key, label, value]) =>
        <PercentField key={key} id={`camera-fog-${key}`} label={label} value={value} set={(next) => setFog(key, next)} />)}
    </div>
    <div className="effect-actions">
      <button type="button" onClick={() => runTest("fogBank")}>Force Fog Bank</button>
      <button type="button" onClick={() => runTest("passCloud")}>Pass Through Cloud</button>
      <button type="button" onClick={() => runTest("emerge")}>Emerge Above Clouds</button>
    </div>
  </InspectorSection>;
}

export function EnvironmentIntensity({ options, update }: Pick<WeatherControlsProps, "options" | "update">) {
  return <>
    <PercentField id="environment-intensity" label="Environmental intensity" value={options.intensity} set={(next) => update("intensity", next)} />
    <div className="journey-picker">
      <label htmlFor="environment-intensity-preset">Intensity preset</label>
      <select id="environment-intensity-preset" value={intensityPresets.some(([value]) => value === options.intensity) ? String(options.intensity) : "custom"}
        onChange={(event) => update("intensity", Number(event.currentTarget.value))}>
        <option value="custom" disabled>Custom</option>
        {intensityPresets.map(([value, label]) => <option key={value} value={value}>{label} · {value}%</option>)}
      </select>
    </div>
  </>;
}
