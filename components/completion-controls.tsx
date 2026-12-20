"use client";

import { MountainSnow } from "lucide-react";
import { useSyncExternalStore } from "react";
import { completionPhases, type CompletionCinematic, type CompletionOptions, type CompletionPhase } from "../environment/completion-cinematic";
import { mountainArchetypes, type MountainArchetype } from "../environment/main-mountain";
import { revealPresets, type RevealPresetId } from "../environment/summit-reveal";
import { metres } from "../environment/vertical-traversal";
import { CameraSelect, CameraSlider } from "./cinematic-controls";
import { InspectorSection } from "./inspector-section";

export type CompletionControlsProps = {
  controller: CompletionCinematic;
  options: CompletionOptions;
  reduced: boolean;
  variant: MountainArchetype;
  play: () => void;
  inspect: (phase: CompletionPhase) => void;
  skip: () => void;
  clean: () => void;
  choosePreset: (id: RevealPresetId) => void;
  chooseVariant: (variant: MountainArchetype) => void;
  update: <K extends keyof CompletionOptions>(key: K, value: CompletionOptions[K]) => void;
};

const timings = [
  ["cloud", "Cloud transition", 1, 2.8],
  ["emerge", "Cloud clearance", .6, 2.1],
  ["arrival", "Snowball arrival", 2, 3.5],
  ["quiet", "Quiet hold", .4, 1.6],
  ["pullback", "Camera pullback", 3.5, 8],
] as const;

export function CompletionControls({ controller, options, reduced, variant, play, inspect, skip, clean,
  choosePreset, chooseVariant, update }: CompletionControlsProps) {
  const { phase, paused } = useSyncExternalStore(controller.subscribeStatus, controller.getStatus, controller.getStatus);
  const running = phase !== "idle" && phase !== "final";
  return <InspectorSection title="Cinematic Reveal" icon={MountainSnow}>
    <div className="cinematic-actions" role="group" aria-label="Completion playback">
      <button type="button" onClick={play}>Play complete cinematic</button>
      <button type="button" onClick={play} disabled={phase === "idle"}>Replay cinematic</button>
      <button type="button" onClick={() => controller.toggle()} disabled={!running}>{paused ? "Resume cinematic" : "Pause cinematic"}</button>
      <button type="button" onClick={skip}>Skip to final composition</button>
      <button type="button" onClick={() => controller.reset()} disabled={phase === "idle"}>Reset cinematic</button>
      <button type="button" onClick={clean}>Clean preview</button>
    </div>
    <p className="cinematic-readout" aria-live="polite" data-completion-phase-label="">
      {phase === "idle" ? "Ready" : completionPhases[phase]}{paused ? " · Paused" : ""}
    </p>
    <CameraSelect id="completion-phase" label="Inspect cinematic phase" value="" change={(value) => {
      if (value) inspect(value as CompletionPhase);
    }}>
      <option value="">Choose a phase</option>
      {Object.entries(completionPhases).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </CameraSelect>
    <CameraSelect id="completion-mood" label="Environmental mood" value="" change={(value) => {
      if (value) choosePreset(value as RevealPresetId);
    }}>
      <option value="">Current environment</option>
      {Object.entries(revealPresets).map(([id, preset]) => <option key={id} value={id}>{preset.label}</option>)}
    </CameraSelect>
    <CameraSelect id="completion-variant" label="Reveal mountain variant" value={variant}
      change={(value) => chooseVariant(value as MountainArchetype)}>
      {Object.entries(mountainArchetypes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </CameraSelect>
    <CameraSlider id="completion-altitude" label="Prototype destination" min={6000} max={10000} step={100}
      value={options.destination} description={metres(options.destination)} change={(value) => update("destination", value)} />
    <CameraSlider id="completion-density" label="Cloud density" min={15} max={100}
      value={options.density} description={`${options.density}%`} change={(value) => update("density", value)} />
    <div className="slider-grid">
      {timings.map(([key, label, min, max]) =>
        <CameraSlider key={key} id={`completion-${key}`} label={label} min={min} max={max} step={.1}
          value={options[key]} description={`${options[key].toFixed(1)} s`} change={(value) => update(key, value)} />)}
      <CameraSlider id="completion-zoom" label="Final framing zoom" min={82} max={112}
        value={options.zoom} description={`${options.zoom}%`} change={(value) => update("zoom", value)} />
      <CameraSlider id="completion-elevation" label="Final framing elevation" min={-10} max={12}
        value={options.elevation} description={`${options.elevation}%`} change={(value) => update("elevation", value)} />
    </div>
    <label className="parallax-control"><span>Reduced-motion cinematic</span>
      <input type="checkbox" role="switch" checked={reduced || options.reduced} disabled={reduced}
        onChange={(event) => update("reduced", event.target.checked)} />
    </label>
  </InspectorSection>;
}
