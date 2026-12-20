"use client";

import { ChevronDown, Layers3, Moon, Move, Palette as PaletteIcon, RotateCcw, Shuffle, Sparkles, Sun, Wind } from "lucide-react";
import type { CSSProperties } from "react";
import { palettes, type PaletteId } from "../environment/palettes";
import type { Settings } from "../environment/settings";
import { moonPhaseName } from "../environment/lighting";
import { TimelineControls, type TimelineControlsProps } from "./timeline-controls";
import { InspectorSection } from "./inspector-section";
import { EnvironmentPicker, WeatherControls, type WeatherControlsProps } from "./weather-controls";
import { EnvironmentDiagnostics } from "./environment-diagnostics";
import { MountainControls, type MountainControlsProps } from "./mountain-controls";
import { CinematicControls, type CinematicControlsProps } from "./cinematic-controls";
import { SummitRevealControls, type RevealControlsProps } from "./summit-reveal-controls";
import { KineticControls, type KineticControlsProps } from "./kinetic-controls";
import { VerticalTraversalControls, type TraversalControlsProps } from "./vertical-traversal-controls";
import { MountainGoatControls, type MountainGoatControlsProps } from "./mountain-goat-controls";
import { CompletionControls, type CompletionControlsProps } from "./completion-controls";

type NumericSetting = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
type SliderSpec = { key: NumericSetting; label: string; min: number; max: number; unit?: string };

const sunManual: SliderSpec[] = [
  { key: "sunX", label: "Sun horizontal", min: 0, max: 100, unit: "%" },
  { key: "sunY", label: "Sun vertical", min: 0, max: 72, unit: "%" },
  { key: "sunIntensity", label: "Sun intensity", min: 0, max: 100, unit: "%" },
  { key: "warmth", label: "Sun warmth", min: 0, max: 100, unit: "%" },
];

const sunShared: SliderSpec[] = [
  { key: "sunSize", label: "Sun size", min: 4, max: 30, unit: "%" },
];

const moonManual: SliderSpec[] = [
  { key: "moonX", label: "Moon horizontal", min: 0, max: 100, unit: "%" },
  { key: "moonY", label: "Moon vertical", min: 0, max: 72, unit: "%" },
];

const moonShared: SliderSpec[] = [
  { key: "moonSize", label: "Moon size", min: 2, max: 20, unit: "%" },
  { key: "moonlight", label: "Moonlight", min: 0, max: 100, unit: "%" },
];

const atmosphereShared: SliderSpec[] = [
  { key: "stars", label: "Star density", min: 0, max: 100, unit: "%" },
  { key: "glow", label: "Atmospheric glow", min: 0, max: 100, unit: "%" },
];

const terrainControls: SliderSpec[] = [
  { key: "layers", label: "Mountain layers", min: 2, max: 9 },
  { key: "height", label: "Ridge height", min: 0, max: 100, unit: "%" },
  { key: "ruggedness", label: "Ruggedness", min: 0, max: 100, unit: "%" },
];

function Slider({ spec, value, change, describe }: {
  spec: SliderSpec; value: number; change: (value: number) => void; describe?: (value: number) => string;
}) {
  const { key, label, min, max, unit = "" } = spec;
  const text = describe ? describe(value) : `${value}${unit}`;
  return (
    <div className="slider">
      <div className="value-row"><label htmlFor={key}>{label}</label><span aria-hidden="true">{text}</span></div>
      <input id={key} type="range" min={min} max={max} value={value}
        aria-valuetext={text} onChange={(event) => change(event.target.valueAsNumber)}
        style={{ "--fill": `${(value - min) / (max - min) * 100}%` } as CSSProperties} />
    </div>
  );
}

type ControlsProps = {
  settings: Settings;
  hidden: boolean;
  timeline: TimelineControlsProps;
  weather: WeatherControlsProps;
  mountain: MountainControlsProps;
  cinematic: CinematicControlsProps;
  reveal: RevealControlsProps;
  completion: CompletionControlsProps;
  kinetic: KineticControlsProps;
  traversal: TraversalControlsProps;
  goat: MountainGoatControlsProps;
  update: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  selectPalette: (palette: PaletteId) => void;
  setSkyStop: (index: number, value: string) => void;
  regenerate: () => void;
  reset: () => void;
};

export function Controls({ settings, hidden, timeline, weather, mountain, cinematic, reveal, completion, kinetic, traversal, goat, update, selectPalette, setSkyStop, regenerate, reset }: ControlsProps) {
  const sky = settings.sky ?? palettes[settings.palette].sky;
  const manual = timeline.mode === "manual";
  const renderSlider = (spec: SliderSpec) => <Slider key={spec.key} spec={spec}
    value={settings[spec.key]} change={(value) => update(spec.key, value)} />;
  return (
    <aside className="inspector" id="environment-controls" aria-labelledby="inspector-title" hidden={hidden} data-lab-ui>
      <header className="inspector-header">
        <div className="inspector-icon"><Layers3 size={20} /></div>
        <div><h2 id="inspector-title">Environment</h2><p>Landscape controls</p></div>
      </header>
      <div className="inspector-scroll" tabIndex={0} aria-label="Environment settings" role="region">
        <CompletionControls {...completion} />
        <VerticalTraversalControls {...traversal} />
        <MountainGoatControls {...goat} />
        <CinematicControls {...cinematic} hidden={hidden} />
        <KineticControls {...kinetic} />
        <SummitRevealControls {...reveal} hidden={hidden} />
        <MountainControls {...mountain} />
        <EnvironmentPicker {...weather} />
        <EnvironmentDiagnostics {...weather} hidden={hidden} />
        <TimelineControls {...timeline} hidden={hidden} />
        <WeatherControls {...weather} hidden={hidden} />
        <InspectorSection title="Palette" icon={PaletteIcon}>
          <div className="palette-grid">
            {(Object.keys(palettes) as PaletteId[]).map((key) => {
              const preset = palettes[key];
              const active = key === settings.palette;
              return <button key={key} type="button" className="preset" aria-pressed={active}
                onClick={() => selectPalette(key)}>
                <span className="preset-swatch" aria-hidden="true" style={{
                  background: `linear-gradient(160deg, ${preset.sky[0]} 0%, ${preset.sky[2]} 49%, ${preset.ridges[2]} 50%, ${preset.ridges[4]} 100%)`,
                }} />
                <span>{preset.name}</span>
              </button>;
            })}
          </div>
          {manual && <details className="gradient-editor">
            <summary>Custom sky gradient <ChevronDown size={14} /></summary>
            <div className="color-stops">
              {["Zenith", "Mid-sky", "Horizon"].map((label, index) =>
                <label key={label}>{label}<input type="color" value={sky[index]}
                  onChange={(event) => setSkyStop(index, event.target.value)} /></label>)}
            </div>
            <button className="restore-sky" disabled={settings.sky === null}
              onClick={() => update("sky", null)} type="button">Restore preset sky</button>
          </details>}
        </InspectorSection>
        <InspectorSection title="Sun" icon={Sun}>
          <div className="slider-grid">
            {sunShared.map(renderSlider)}
            {manual ? sunManual.map(renderSlider) : renderSlider({ key: "sunArc", label: "Solar arc height", min: 12, max: 50, unit: "%" })}
          </div>
        </InspectorSection>
        <InspectorSection title="Moon" icon={Moon}>
          <Slider spec={{ key: "moonPhase", label: "Moon phase", min: 0, max: 100 }}
            value={settings.moonPhase} change={(value) => update("moonPhase", value)} describe={moonPhaseName} />
          <div className="slider-grid">
            {moonShared.map(renderSlider)}
            {manual && moonManual.map(renderSlider)}
          </div>
          <label className="parallax-control">
            <span>Show moon alongside sun</span>
            <input type="checkbox" role="switch" checked={settings.simultaneous}
              onChange={(event) => update("simultaneous", event.target.checked)} />
          </label>
        </InspectorSection>
        <InspectorSection title="Celestial atmosphere" icon={Sparkles}>
          <div className="slider-grid">
            {atmosphereShared.map(renderSlider)}
            {manual && renderSlider({ key: "haze", label: "Atmospheric haze", min: 0, max: 100, unit: "%" })}
          </div>
        </InspectorSection>
        <InspectorSection title="Terrain" icon={Layers3}>
          <div className="slider-grid">
            {terrainControls.map(renderSlider)}
            <div className="seed-field">
              <label htmlFor="seed">Terrain seed</label>
              <input id="seed" value={settings.seed} maxLength={40} autoComplete="off" spellCheck={false}
                onChange={(event) => update("seed", event.target.value)} />
            </div>
          </div>
        </InspectorSection>
        <InspectorSection title="Motion" icon={Move}>
          <label className="parallax-control">
            <span><Wind size={15} /> Parallax preview</span>
            <input type="checkbox" role="switch" checked={settings.parallax}
              onChange={(event) => update("parallax", event.target.checked)} />
          </label>
        </InspectorSection>
      </div>
      <footer className="inspector-footer">
        <button type="button" className="reset-button" onClick={reset}><RotateCcw size={15} /> Reset</button>
        <button type="button" className="regenerate-button" onClick={regenerate}><Shuffle size={16} /> Regenerate</button>
      </footer>
    </aside>
  );
}
