"use client";

import { MountainSnow } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { CinematicCamera } from "../environment/cinematic-camera";
import { revealDurations, revealPacing, revealPhase, revealPresets, type RevealOptions, type RevealPresetId } from "../environment/summit-reveal";
import { CameraSelect, CameraSlider } from "./cinematic-controls";
import { InspectorSection } from "./inspector-section";

export type RevealControlsProps = {
  controller: CinematicCamera;
  options: RevealOptions;
  mediaReduced: boolean;
  enable: () => void;
  choosePreset: (id: RevealPresetId) => void;
  update: <K extends keyof RevealOptions>(key: K, value: RevealOptions[K]) => void;
};

const noSubscription = () => () => {};
const switches = [
  ["clouds", "Cloud traversal"], ["flag", "Summit flag"], ["route", "Completed route"], ["results", "Results safe-area preview"],
] as const;

export function SummitRevealControls({ controller, options, mediaReduced, enable, choosePreset, update, hidden }:
  RevealControlsProps & { hidden: boolean }) {
  const status = useSyncExternalStore(hidden ? noSubscription : controller.subscribe, controller.getStatus, controller.getStatus);
  const action = (work: () => void) => () => { enable(); work(); };
  const progress = Math.max(0, status.position - 2);
  const percent = Math.round(progress * 100);
  const playing = status.playing && status.target === 3;
  const phase = status.position < 2 && playing ? "Climbing to Summit" : status.position < 2 ? "Summit reveal ready"
    : revealPhase(progress, revealPacing[options.pacing]);
  return <InspectorSection title="Summit Reveal" icon={MountainSnow}>
    <div className="cinematic-actions" role="group" aria-label="Summit reveal playback">
      <button type="button" onClick={action(() => controller.previewReveal(false))}>Preview successful reveal</button>
      <button type="button" onClick={action(() => controller.previewReveal(true))}>Preview complete ascent and reveal</button>
      <button type="button" onClick={action(() => controller.view(2, controller.getFrame().close))}>Restart reveal</button>
      <button type="button" onClick={action(() => playing ? controller.pause() : controller.playReveal())}>
        {playing ? "Pause reveal" : "Play reveal"}
      </button>
      <button type="button" onClick={action(() => controller.view(3, controller.getFrame().close))}>Skip to final composition</button>
    </div>
    <p className="cinematic-readout" aria-live="polite" data-reveal-phase-label="">{phase}</p>
    <CameraSlider id="reveal-timeline" label="Reveal timeline" min={0} max={100} value={percent}
      description={`${percent}% · ${phase}`} change={(value) => action(() => controller.view(2 + value / 100, controller.getFrame().close))()} />
    <CameraSelect id="reveal-preset" label="Environmental reveal presets" value="" change={(value) => {
      if (value) choosePreset(value as RevealPresetId);
    }}>
      <option value="">Choose a test environment</option>
      {Object.entries(revealPresets).map(([id, preset]) => <option key={id} value={id}>{preset.label}</option>)}
    </CameraSelect>
    <CameraSelect id="reveal-duration" label="Reveal duration" value={options.duration} change={(value) => update("duration", Number(value))}>
      {Object.entries(revealDurations).map(([name, ms]) => <option key={ms} value={ms}>{name} · {ms / 1000} s</option>)}
    </CameraSelect>
    <CameraSelect id="reveal-pacing" label="Phase timing" value={options.pacing} change={(value) => update("pacing", value as RevealOptions["pacing"])}>
      {Object.entries(revealPacing).map(([id, timing]) => <option key={id} value={id}>{timing.label}</option>)}
    </CameraSelect>
    <div className="slider-grid">
      <CameraSlider id="reveal-zoom" label="Final camera zoom" min={82} max={114} value={options.zoom}
        description={`${options.zoom}%`} change={(value) => update("zoom", value)} />
      <CameraSlider id="reveal-elevation" label="Final camera elevation" min={-12} max={15} value={options.elevation}
        description={`${options.elevation > 0 ? "+" : ""}${options.elevation}%`} change={(value) => update("elevation", value)} />
    </div>
    <CameraSlider id="reveal-intensity" label="Cloud bank intensity" min={0} max={100} value={options.intensity}
      description={`${options.intensity}%`} change={(value) => update("intensity", value)} />
    {switches.map(([key, label]) => <label key={key} className="parallax-control">
      <span>{label}</span><input type="checkbox" role="switch" checked={options[key]}
        onChange={(event) => update(key, event.target.checked)} />
    </label>)}
    <label className="parallax-control"><span>Reduced-motion reveal preview</span>
      <input type="checkbox" role="switch" checked={mediaReduced || options.reduced} disabled={mediaReduced}
        onChange={(event) => update("reduced", event.target.checked)} />
    </label>
  </InspectorSection>;
}

export function RevealPresentation({ controller, enabled, showResults }: {
  controller: CinematicCamera; enabled: boolean; showResults: boolean;
}) {
  const getDisplay = () => {
    const { position, target } = controller.getStatus();
    if (!enabled) return "none";
    if (position === 3) return "finished";
    return target === 3 ? "skip" : "none";
  };
  const display = useSyncExternalStore(controller.subscribe, getDisplay, () => "none");
  return <>
    {display === "skip" && <button className="reveal-skip" type="button" data-lab-ui=""
      onClick={() => controller.view(3, controller.getFrame().close)}>Skip cinematic reveal</button>}
    {display === "finished" && showResults && <section className="reveal-results" aria-label="Development results placement" data-lab-ui="">
      <div className="reveal-results-heading">
        <h2>Summit reached</h2>
        <p>Total score <span>—</span></p>
      </div>
      <div className="reveal-results-footer">
        <dl><div><dt>Base Camp</dt><dd>—</dd></div><div><dt>Ridge</dt><dd>—</dd></div><div><dt>Summit</dt><dd>—</dd></div></dl>
        <div className="reveal-results-actions"><button type="button" disabled>Share</button>
          <button type="button" disabled>Challenge</button><button type="button" disabled>Continue</button></div>
      </div>
    </section>}
  </>;
}
