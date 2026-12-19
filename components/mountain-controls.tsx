"use client";

import { Mountain, Shuffle } from "lucide-react";
import type { CSSProperties } from "react";
import { alpineTreatments, defaultAlpineTreatment, mountainArchetypes, type AlpineTreatment, type MountainSpec } from "../environment/main-mountain";
import { cameraPresets, defaultCamera, type CameraSettings } from "../environment/mountain-camera";
import type { MountainGuides } from "../environment/main-mountain-renderer";
import { InspectorSection } from "./inspector-section";

export type MountainControlsProps = {
  spec: MountainSpec;
  camera: CameraSettings;
  guides: MountainGuides;
  visible: boolean;
  update: (change: Partial<MountainSpec>) => void;
  aim: (change: Partial<CameraSettings>) => void;
  guide: (key: keyof MountainGuides, value: boolean) => void;
  show: (value: boolean) => void;
  regenerate: () => void;
};

const terrainSliders = [
  ["height", "Mountain height", 70, 140],
  ["width", "Mountain width", 70, 140],
  ["ruggedness", "Terrain ruggedness", 0, 100],
  ["complexity", "Rock face complexity", 0, 100],
  ["vegetation", "Mountain vegetation density", 0, 100],
  ["snow", "Snow coverage", 0, 100],
  ["snowline", "Snowline elevation", 32, 98],
] as const;

const cameraSliders = [
  ["horizontal", "Camera horizontal position", -100, 100],
  ["vertical", "Camera vertical position", -100, 100],
  ["zoom", "Camera zoom", 60, 170],
] as const;

const guideLabels: Record<keyof MountainGuides, string> = {
  zones: "Show elevation zones", route: "Show route anchors", bounds: "Show mountain bounds", safe: "Show gameplay safe areas",
};

function MountainSlider({ name, label, min, max, value, change }: {
  name: string; label: string; min: number; max: number; value: number; change: (value: number) => void;
}) {
  const id = `mountain-${name}`;
  return <div className="slider">
    <div className="value-row"><label htmlFor={id}>{label}</label><span aria-hidden="true">{value}%</span></div>
    <input id={id} type="range" min={min} max={max} value={value} aria-valuetext={`${value}%`}
      onChange={(event) => change(event.currentTarget.valueAsNumber)}
      style={{ "--fill": `${(value - min) / (max - min) * 100}%` } as CSSProperties} />
  </div>;
}

export function MountainControls({ spec, camera, guides, visible, show, update, aim, guide, regenerate }: MountainControlsProps) {
  return <InspectorSection title="Main Mountain" icon={Mountain}>
    <label className="parallax-control">
      <span>Show main mountain</span>
      <input id="mountain-visible" type="checkbox" role="switch" checked={visible} onChange={(event) => show(event.target.checked)} />
    </label>
    <div className="seed-field mountain-field">
      <label htmlFor="mountain-framing">Development framing</label>
      <select id="mountain-framing" value={camera.framing}
        onChange={(event) => aim({ ...defaultCamera, framing: event.target.value as CameraSettings["framing"] })}>
        {Object.entries(cameraPresets).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    <div className="seed-field mountain-field">
      <label htmlFor="mountain-archetype">Mountain archetype</label>
      <select id="mountain-archetype" value={spec.archetype}
        onChange={(event) => update({ archetype: event.target.value as MountainSpec["archetype"] })}>
        {Object.entries(mountainArchetypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    {spec.archetype === "alpine" && <div className="seed-field mountain-field">
      <label htmlFor="mountain-treatment">Alpine treatment</label>
      <select id="mountain-treatment" value={spec.treatment ?? defaultAlpineTreatment}
        onChange={(event) => update({ treatment: event.target.value as AlpineTreatment })}>
        {Object.entries(alpineTreatments).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>}
    <div className="seed-field mountain-field">
      <label htmlFor="mountain-seed">Mountain seed</label>
      <input id="mountain-seed" value={spec.seed} maxLength={40} spellCheck={false} autoComplete="off"
        onChange={(event) => update({ seed: event.target.value })} />
    </div>
    <button type="button" className="mountain-regenerate" onClick={regenerate}><Shuffle size={14} /> Regenerate mountain</button>
    <div className="slider-grid">
      {terrainSliders.map(([key, label, min, max]) => <MountainSlider key={key} name={key} label={label}
        min={min} max={max} value={spec[key]} change={(value) => update({ [key]: value })} />)}
      {cameraSliders.map(([key, label, min, max]) => <MountainSlider key={key} name={key} label={label}
        min={min} max={max} value={camera[key]} change={(value) => aim({ [key]: value })} />)}
    </div>
    {(Object.keys(guideLabels) as (keyof MountainGuides)[]).map((key) => <label key={key} className="parallax-control">
      <span>{guideLabels[key]}</span>
      <input type="checkbox" role="switch" checked={guides[key]} onChange={(event) => guide(key, event.target.checked)} />
    </label>)}
  </InspectorSection>;
}
