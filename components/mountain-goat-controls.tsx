"use client";

import { MountainSnow } from "lucide-react";
import { useState } from "react";
import { CameraSelect, CameraSlider } from "./cinematic-controls";
import { InspectorSection } from "./inspector-section";
import { goatDesigns, snowballVersions, type GoatConcept } from "../environment/goat-designs";
import { goatClips, type GoatClip, type GoatOptions } from "../environment/goat-motion";
import { GoatArtwork } from "../environment/mountain-goat";
import { altitudeZones, traversalWorld } from "../environment/vertical-traversal";

const lighting = { Dawn: 6.1, Daylight: 12, Sunset: 18.6, Night: 23 } as const;

export type MountainGoatControlsProps = {
  options: GoatOptions;
  update: <K extends keyof GoatOptions>(key: K, value: GoatOptions[K]) => void;
  play: (clip: GoatClip) => void;
  visit: (altitude: number) => void;
  light: (hour: number) => void;
  playTraversal: () => void;
  clean: () => void;
};

export function MountainGoatControls({ options, update, play, visit, light, playTraversal, clean }: MountainGoatControlsProps) {
  const [compare, setCompare] = useState(false);
  return <InspectorSection title="Mountain Goat" icon={MountainSnow}>
    <CameraSelect id="goat-concept" label="Snowball version" value={options.concept}
      change={(value) => update("concept", value as GoatConcept)}>
      {snowballVersions.map((key) => <option key={key} value={key}>{goatDesigns[key].label}</option>)}
    </CameraSelect>
    <div className="cinematic-actions">
      <button type="button" onClick={() => update("scale", 100)}>Gameplay size</button>
      <button type="button" onClick={() => update("scale", 180)}>Enlarge for inspection</button>
      <button type="button" aria-expanded={compare} aria-controls="goat-compare" onClick={() => setCompare(!compare)}>
        Compare versions
      </button>
    </div>
    {compare && <div id="goat-compare" className="goat-compare" role="group" aria-label="Snowball comparison">
      {snowballVersions.map((key) => <button type="button" key={key}
        aria-pressed={options.concept === key} onClick={() => update("concept", key)}>
        <svg className="mountain-goat" data-goat-concept={key} viewBox="-49 -89 114 97" aria-hidden="true">
          <GoatArtwork concept={key} />
        </svg>
        {goatDesigns[key].name}
      </button>)}
    </div>}
    <CameraSlider id="goat-scale" label="Character scale" min={70} max={180} step={5} value={options.scale}
      description={`${options.scale}%`} change={(value) => update("scale", value)} />
    <CameraSelect id="goat-facing" label="Facing direction" value={options.facing}
      change={(value) => update("facing", value as GoatOptions["facing"])}>
      <option value="auto">Automatic</option><option value="left">Left</option><option value="right">Right</option>
    </CameraSelect>
    <div className="cinematic-actions" role="group" aria-label="Goat animation previews">
      {Object.entries(goatClips).map(([clip, label]) =>
        <button key={clip} type="button" onClick={() => play(clip as GoatClip)}>{label}</button>)}
    </div>
    <label className="parallax-control"><span>Random idle behaviours</span>
      <input type="checkbox" role="switch" checked={options.idleBehaviours}
        onChange={(event) => update("idleBehaviours", event.currentTarget.checked)} />
    </label>
    <CameraSelect id="goat-zone" label="Goat environment" value="" change={(value) => { if (value) visit(Number(value)); }}>
      <option value="">Choose an altitude zone</option>
      {altitudeZones.map(({ from, name }) =>
        <option key={from} value={from ? from + traversalWorld.blend + 55 : 0}>{name}</option>)}
    </CameraSelect>
    <CameraSelect id="goat-lighting" label="Goat time of day" value="" change={(value) => { if (value) light(Number(value)); }}>
      <option value="">Choose lighting</option>
      {Object.entries(lighting).map(([label, hour]) => <option key={label} value={hour}>{label}</option>)}
    </CameraSelect>
    <div className="cinematic-actions">
      <button type="button" onClick={playTraversal}>Preview goat departure and arrival</button>
      <button type="button" onClick={clean}>Clean goat preview</button>
    </div>
  </InspectorSection>;
}
