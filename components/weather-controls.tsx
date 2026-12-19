"use client";

import { Cloud, CloudSun, SlidersHorizontal, Wind } from "lucide-react";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { environmentalJourneys, type EnvironmentId } from "../environment/environment-journeys";
import { weatherControlValue, weatherPresets, type Effect, type Quality, type WeatherControl,
  type WeatherOptions, type WeatherPreset, type WeatherRuntime, type WeatherTest } from "../environment/weather";
import type { LightingMode } from "../environment/settings";
import { InspectorSection } from "./inspector-section";
import { CameraFogControls, EnvironmentIntensity } from "./environment-diagnostics";

export type WeatherControlsProps = {
  environmentId: EnvironmentId;
  options: WeatherOptions;
  weather: WeatherRuntime;
  selectEnvironment: (id: EnvironmentId) => void;
  selectPreset: (id: WeatherPreset) => void;
  update: <K extends keyof WeatherOptions>(key: K, value: WeatherOptions[K]) => void;
  runTest: (test: WeatherTest) => void;
  reduced: boolean;
  clockPlaying: boolean;
  ambienceRunning: boolean;
  lightingMode: LightingMode;
};

const controls: Record<WeatherControl, string> = {
  cover: "Cloud coverage", cloudOpacity: "Cloud opacity", cloudSpeed: "Cloud movement speed", fog: "Fog density",
  fogHeight: "Fog height", windSpeed: "Wind speed", direction: "Wind direction", gust: "Gust intensity",
  precipitation: "Precipitation intensity", rain: "Rain intensity", snow: "Snow intensity", leaves: "Leaf intensity",
  vegetation: "Vegetation density", wildlife: "Wildlife frequency",
};
const effects: Record<Effect, string> = {
  clouds: "Clouds", fog: "Fog and mist", rain: "Rain", snow: "Snow", vegetation: "Vegetation",
  leaves: "Falling leaves", wildlife: "Wildlife", foreground: "Foreground silhouettes",
};

export function EnvironmentPicker({ environmentId, selectEnvironment }: Pick<WeatherControlsProps, "environmentId" | "selectEnvironment">) {
  return <div className="control-section environment-picker">
    <label htmlFor="environment-journey"><CloudSun size={16} aria-hidden="true" /> Environmental journey</label>
    <select id="environment-journey" value={environmentId} onChange={(event) => selectEnvironment(event.target.value as EnvironmentId)}>
      {(Object.keys(environmentalJourneys) as EnvironmentId[]).map((id) =>
        <option key={id} value={id}>{environmentalJourneys[id].lighting.name}</option>)}
    </select>
  </div>;
}

function WeatherSlider({ name, override, weather, change, hidden }: {
  name: WeatherControl; override?: number; weather: WeatherRuntime; change: (value: number) => void; hidden: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const direction = name === "direction";
  const max = direction ? 359 : 100;
  const unit = direction ? "°" : "%";
  const initial = Math.min(max, Math.round(override ?? weatherControlValue(weather.getFrame().input, name)));

  useLayoutEffect(() => {
    if (hidden) return;
    let last = -1;
    return weather.subscribe(({ input: state, elapsed }) => {
      const slider = input.current!;
      if (elapsed > last && elapsed - last < 0.16) return;
      last = elapsed;
      const value = Math.min(max, Math.round(override ?? weatherControlValue(state, name)));
      const text = `${value}${unit}`;
      if (slider.valueAsNumber !== value) slider.value = String(value);
      if (slider.getAttribute("aria-valuetext") === text) return;
      slider.setAttribute("aria-valuetext", text);
      slider.style.setProperty("--fill", `${value / max * 100}%`);
      readout.current!.textContent = text;
    });
  }, [weather, name, override, max, unit, hidden]);

  return <div className="slider">
    <div className="value-row">
      <label htmlFor={`weather-${name}`}>{controls[name]}</label>
      <span ref={readout} aria-hidden="true">{initial}{unit}</span>
    </div>
    <input id={`weather-${name}`} ref={input} type="range" min={0} max={max} defaultValue={initial}
      aria-valuetext={`${initial}${unit}`} style={{ "--fill": `${initial / max * 100}%` } as CSSProperties}
      onChange={(event) => change(event.currentTarget.valueAsNumber)} />
  </div>;
}

export function WeatherControls({ options, weather, selectPreset, update, runTest, hidden }: WeatherControlsProps & { hidden: boolean }) {
  const slider = (name: WeatherControl) => <WeatherSlider key={name} name={name} override={options.overrides[name]}
    weather={weather} hidden={hidden} change={(value) => update("overrides", { ...options.overrides, [name]: value })} />;

  return <>
    <InspectorSection title="Weather" icon={Cloud} initiallyOpen>
      <EnvironmentIntensity options={options} update={update} />
      <div className="journey-picker">
        <label htmlFor="weather-preset">Weather preset</label>
        <select id="weather-preset" value={options.automatic ? "" : options.preset}
          onChange={(event) => event.target.value ? selectPreset(event.target.value as WeatherPreset) : update("automatic", true)}>
          <option value="">Follow journey</option>
          {(Object.keys(weatherPresets) as WeatherPreset[]).map((id) =>
            <option key={id} value={id}>{weatherPresets[id].name}</option>)}
        </select>
      </div>
      <label className="parallax-control">
        <span>Automatic weather evolution</span>
        <input type="checkbox" role="switch" checked={options.automatic}
          onChange={(event) => update("automatic", event.target.checked)} />
      </label>
      <div className="slider transition-field">
        <div className="value-row"><label htmlFor="weather-duration">Weather transition duration</label><span>{options.duration}s</span></div>
        <input id="weather-duration" type="range" min={0} max={15} value={options.duration}
          aria-valuetext={`${options.duration} seconds`} style={{ "--fill": `${options.duration / 15 * 100}%` } as CSSProperties}
          onChange={(event) => update("duration", event.currentTarget.valueAsNumber)} />
      </div>
      <div className="slider-grid">
        {(["cover", "cloudOpacity", "cloudSpeed", "fog", "fogHeight", "precipitation", "rain", "snow"] as const).map(slider)}
      </div>
      <button type="button" className="restore-sky" disabled={!Object.keys(options.overrides).length}
        onClick={() => update("overrides", {})}>Restore weather values</button>
    </InspectorSection>
    <CameraFogControls options={options} weather={weather} update={update} runTest={runTest} />
    <InspectorSection title="Wind & living details" icon={Wind}>
      <div className="slider-grid">
        {(["windSpeed", "direction", "gust", "vegetation", "wildlife", "leaves"] as const).map(slider)}
      </div>
      <div className="effect-actions"><button type="button" onClick={() => runTest("wildlife")}>Force Wildlife Event</button></div>
    </InspectorSection>
    <InspectorSection title="Effect visibility & quality" icon={SlidersHorizontal}>
      <p className="timeline-note">Visibility applies to the current weather. Use Diagnostics to cue an effect directly.</p>
      <div className="effect-grid">
        {(Object.keys(effects) as Effect[]).map((effect) =>
          <label className="parallax-control" key={effect}>
            <span>{effects[effect]}</span>
            <input type="checkbox" role="switch" checked={options.effects[effect]}
              onChange={(event) => update("effects", { ...options.effects, [effect]: event.target.checked })} />
          </label>)}
      </div>
      <div className="journey-picker">
        <label htmlFor="weather-quality">Environmental quality</label>
        <select id="weather-quality" value={options.quality}
          onChange={(event) => update("quality", event.target.value as Quality)}>
          <option value="auto">Auto</option><option value="high">High</option>
          <option value="balanced">Medium</option><option value="low">Low</option>
        </select>
      </div>
    </InspectorSection>
  </>;
}
