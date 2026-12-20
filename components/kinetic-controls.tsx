"use client";

import { TrendingUp } from "lucide-react";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ascentTarget, positionAtElevation, type CinematicCamera } from "../environment/cinematic-camera";
import { kineticPresets, parseOutcomes, type AnswerOutcome, type KineticOptions } from "../environment/kinetic-ascent";
import { defaultWorldScale, type MountainGeometry } from "../environment/main-mountain";
import { CameraSelect, CameraSlider } from "./cinematic-controls";
import { InspectorSection } from "./inspector-section";

const noSubscription = () => () => {};
const names: Record<AnswerOutcome, string> = { correct: "Correct", incorrect: "Incorrect", duplicate: "Duplicate" };
const sliders = [
  ["gain", "Correct elevation gain", 1, 30, 1, "% of stage"], ["loss", "Incorrect elevation loss", 0, 30, 1, "% of stage"],
  ["interval", "Answer reveal interval", 140, 1500, 20, "ms"], ["acceleration", "Acceleration", 5, 95, 1, "% height/s²"],
  ["velocity", "Maximum velocity", 6, 35, 1, "% height/s"], ["deceleration", "Deceleration", 15, 125, 1, "% height/s²"],
  ["momentum", "Momentum multiplier", 1, 1.6, .02, "×"], ["atmosphere", "Cloud traversal intensity", 0, 100, 1, "%"],
  ["mountainHeight", "Fictional height at 10× world scale", 500, 9000, 100, "m"],
] as const;

export type KineticControlsProps = {
  controller: CinematicCamera; world: MountainGeometry; options: KineticOptions; hidden: boolean;
  enable: () => void; clean: () => void; scaleWorld: (value: number) => void;
  update: <K extends keyof KineticOptions>(key: K, value: KineticOptions[K]) => void;
};

export function KineticControls({ controller, world, options, hidden, enable, clean, scaleWorld, update }: KineticControlsProps) {
  const [sequence, setSequence] = useState("CCCCC");
  const [last, setLast] = useState<AnswerOutcome[] | null>(null);
  const status = useSyncExternalStore(hidden ? noSubscription : controller.subscribe, controller.getStatus, controller.getStatus);
  const parsed = parseOutcomes(sequence);
  const startHeight = Math.ceil(world.anchors.base.elevation / world.height * 1000) / 10;
  const elevation = status.kinetic?.elevation ?? ascentTarget(world, Math.min(2, status.position)).elevation;
  const altitude = Math.max(startHeight, Math.round(elevation / world.height * 1000) / 10);
  function play(answers: AnswerOutcome[]) {
    enable();
    setLast(answers);
    controller.previewKinetic(world, answers);
  }
  function inspect(position: number) {
    enable();
    controller.inspectKinetic(world, position);
  }
  return <InspectorSection title="Kinetic Ascent" icon={TrendingUp}>
    <CameraSelect id="kinetic-world-scale" label="Mountain world scale" value={world.worldScale} change={(value) => scaleWorld(Number(value))}>
      {[1, 5, 10, 15].map((value) => <option key={value} value={value}>{value}×</option>)}
    </CameraSelect>
    <CameraSelect id="kinetic-magnification" label="Gameplay camera magnification" value={options.magnification}
      change={(value) => {
        if (!status.close) inspect(Math.min(2, status.position));
        update("magnification", Number(value));
      }}>
      {[1, 1.5, 2, 2.5].map((value) => <option key={value} value={value}>{value}×{value === 1 ? " · 003F.1" : ""}</option>)}
    </CameraSelect>
    <div className="cinematic-actions" role="group" aria-label="Gameplay camera views">
      {["Base Camp", "Ridge", "Summit"].map((stage, index) =>
        <button type="button" key={stage} onClick={() => inspect(index)}>Close {stage}</button>)}
      <button type="button" onClick={() => { enable(); controller.view(Math.min(2, status.position)); }}>Use cinematic framing</button>
    </div>
    <CameraSlider id="kinetic-altitude" label="Current elevation" min={startHeight} max={100} step={.1} value={altitude}
      description={`${altitude}% of mountain height`} change={(value) => inspect(positionAtElevation(world, value / 100))} />
    <CameraSelect id="kinetic-preset" label="Ridge Recall simulation" value={sequence} change={setSequence}>
      <option value={Object.values(kineticPresets).includes(sequence) ? "" : sequence}>Custom sequence</option>
      {Object.entries(kineticPresets).map(([name, value]) => <option key={name} value={value}>{name}</option>)}
    </CameraSelect>
    <div className="seed-field">
      <label htmlFor="kinetic-sequence">Ordered outcomes</label>
      <input id="kinetic-sequence" value={sequence} maxLength={32} spellCheck={false}
        aria-describedby="kinetic-sequence-help" aria-invalid={!parsed} onChange={(event) => setSequence(event.currentTarget.value)} />
    </div>
    <p className="cinematic-readout" id="kinetic-sequence-help">Up to ten outcomes. C correct, I incorrect, D duplicate.</p>
    <div className="cinematic-actions">
      <button type="button" disabled={!parsed} onClick={() => parsed && play(parsed)}>Play sequence</button>
      <button type="button" onClick={() => { setSequence(kineticPresets["Ten correct"]); play(parseOutcomes(kineticPresets["Ten correct"])!); }}>Perfect ascent</button>
      <button type="button" disabled={!last} onClick={() => last && play(last)}>Replay sequence</button>
      <button type="button" onClick={() => inspect(1)}>Reset to Ridge</button>
      <button type="button" onClick={() => { enable(); controller.previewReveal(true, true); }}>Complete close ascent and reveal</button>
      <button type="button" onClick={clean}>Clean kinetic preview</button>
    </div>
    <div className="slider-grid">
      {sliders.map(([key, label, min, max, step, unit]) => <CameraSlider key={key} id={`kinetic-${key}`} label={label}
        min={min} max={max} step={step} value={options[key]} description={`${options[key]} ${unit}`} change={(value) => update(key, value)} />)}
    </div>
    {([["indicator", "Altitude indicator"], ["metres", "Show fictional metres"]] as const).map(([key, label]) =>
      <label key={key} className="parallax-control"><span>{label}</span>
        <input type="checkbox" role="switch" checked={options[key]} onChange={(event) => update(key, event.currentTarget.checked)} />
      </label>)}
  </InspectorSection>;
}

export function KineticOverlay({ controller, world, options, enabled }: Pick<KineticControlsProps, "controller" | "world" | "options">
  & { enabled: boolean }) {
  const scale = useRef<HTMLElement>(null);
  const marker = useRef<HTMLElement>(null);
  const earned = useRef<HTMLElement>(null);
  const reading = useRef<HTMLElement>(null);
  const floors = world.anchors;
  const relative = (elevation: number) => (elevation - floors.base.elevation) / (floors.summit.elevation - floors.base.elevation);
  const statusText = () => {
    const result = controller.getStatus().kinetic;
    return enabled && result?.outcome ? `${names[result.outcome]} · ${result.answered}/${result.count}` : "";
  };
  const outcome = useSyncExternalStore(controller.subscribe, statusText, () => "");
  useLayoutEffect(() => controller.subscribeFrame(({ kinetic, close, position }) => {
    const hud = scale.current!;
    const visible = Boolean(close && position <= 2 && enabled && options.indicator);
    hud.hidden = !visible;
    if (!visible) return;
    const elevation = kinetic?.elevation ?? ascentTarget(world, position).elevation;
    const progress = relative(elevation);
    marker.current!.style.transform = `translateY(${((1 - progress) * 100).toFixed(3)}%)`;
    const target = relative(kinetic?.target ?? elevation);
    earned.current!.hidden = Math.abs(target - progress) < .006;
    earned.current!.style.transform = `translateY(${((1 - target) * 100).toFixed(3)}%)`;
    const metres = Math.round(elevation / world.height * options.mountainHeight * world.worldScale / defaultWorldScale);
    const percent = Math.round(progress * 100);
    const value = String(percent);
    if (hud.getAttribute("aria-valuenow") !== value) hud.setAttribute("aria-valuenow", value);
    if (reading.current && options.metres) {
      const label = `${metres.toLocaleString("en-US")} m`;
      if (reading.current.textContent !== label) {
        reading.current.textContent = label;
        hud.setAttribute("aria-valuetext", `${label}, fictional altitude`);
      }
    } else hud.removeAttribute("aria-valuetext");
  }), [controller, enabled, floors, options.indicator, options.metres, options.mountainHeight, world]);
  return <>
    <aside className="altitude-scale" ref={scale} hidden role="meter" aria-label="Altitude along the climb"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} data-kinetic-altitude="">
      <div className="altitude-track">
        {(["summit", "ridge", "base"] as const).map((key) => <span key={key} className="altitude-stage"
          style={{ top: `${(1 - relative(floors[key].elevation)) * 100}%` }}>
          {key === "base" ? "Base Camp" : key === "ridge" ? "Ridge" : "Summit"}
        </span>)}
        <span ref={marker} className="altitude-travel" aria-hidden="true"><i /></span>
        <span ref={earned} className="altitude-travel altitude-earned" hidden aria-hidden="true"><i /></span>
      </div>
      {options.metres && <small><span ref={reading} /> · fictional</small>}
    </aside>
    <p className="kinetic-feedback" data-kinetic-feedback="" role="status" aria-live="polite">{outcome}</p>
  </>;
}
