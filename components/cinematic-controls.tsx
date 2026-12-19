"use client";

import { Video } from "lucide-react";
import { useSyncExternalStore, type CSSProperties } from "react";
import { ascentDurations, ascentEasings, ascentTarget, positionAtElevation, type AscentOptions, type CinematicCamera } from "../environment/cinematic-camera";
import type { MountainGeometry } from "../environment/main-mountain";
import { InspectorSection } from "./inspector-section";

export type CinematicControlsProps = {
  controller: CinematicCamera;
  world: MountainGeometry;
  options: AscentOptions;
  mediaReduced: boolean;
  enable: () => void;
  update: <K extends keyof AscentOptions>(key: K, value: AscentOptions[K]) => void;
};

const views = ["Base Camp", "Ridge", "Summit"];
const noSubscription = () => () => {};

export function CameraSlider({ id, label, min, max, step = 1, value, description, change }: {
  id: string; label: string; min: number; max: number; step?: number; value: number; description: string;
  change: (value: number) => void;
}) {
  return <div className="slider">
    <div className="value-row"><label htmlFor={id}>{label}</label><span aria-hidden="true">{description}</span></div>
    <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={description}
      style={{ "--fill": `${100 * (value - min) / (max - min)}%` } as CSSProperties}
      onChange={(event) => change(event.currentTarget.valueAsNumber)} />
  </div>;
}

export function CameraSelect({ id, label, value, change, children }: {
  id: string; label: string; value: string | number; change: (value: string) => void; children: React.ReactNode;
}) {
  return <div className="seed-field mountain-field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={(event) => change(event.currentTarget.value)}>{children}</select>
  </div>;
}

export function CinematicControls({ controller, world, options, mediaReduced, enable, update, hidden }:
  CinematicControlsProps & { hidden: boolean }) {
  const status = useSyncExternalStore(hidden ? noSubscription : controller.subscribe, controller.getStatus, controller.getStatus);
  const { position, playing, entry } = status;
  const ascentPosition = Math.min(2, position);
  const target = ascentTarget(world, ascentPosition, entry);
  const elevation = Math.round(100 * target.elevation / world.height);
  const progress = Math.round(ascentPosition * 50);
  const stage = position > 2 ? "Summit reveal" : Number.isInteger(position) ? views[position] : position < 1 ? "Base Camp to Ridge" : "Ridge to Summit";
  const action = (run: () => void) => () => { enable(); run(); };
  return <InspectorSection title="Cinematic Camera" icon={Video}>
    <div className="cinematic-actions" role="group" aria-label="Gameplay views">
      {views.map((label, i) => <button key={label} type="button" onClick={action(() => controller.view(i))}>{label} view</button>)}
    </div>
    <div className="cinematic-actions" role="group" aria-label="Ascent previews">
      <button type="button" onClick={action(() => controller.go(1))}>Ascend to Ridge</button>
      <button type="button" onClick={action(() => controller.go(2))}>Ascend to Summit</button>
      <button type="button" onClick={action(() => controller.go(0))}>Return to Base Camp</button>
      <button type="button" onClick={action(() => controller.preview())}>Preview complete ascent</button>
      <button type="button" onClick={action(() => playing ? controller.pause() : controller.play())}>{playing ? "Pause ascent" : "Play ascent"}</button>
      <button type="button" onClick={action(() => controller.view(0))}>Restart sequence</button>
    </div>
    <p className="cinematic-readout" data-cinematic-readout>{stage} · {elevation}% elevation
      <br />{Math.round(target.x)} x · {Math.round(target.elevation)} world elevation</p>
    <div className="slider-grid">
      <CameraSlider id="ascent-timeline" label="Ascent timeline" min={0} max={100} value={progress}
        description={`${progress}% · ${stage}`} change={(value) => action(() => controller.view(value / 50))()} />
      <CameraSlider id="ascent-elevation" label="Camera elevation" min={Math.round(world.anchors.base.elevation / world.height * 100)}
        max={100} value={elevation} description={`${elevation}% of mountain height`}
        change={(value) => action(() => controller.view(positionAtElevation(world, value / 100)))()} />
      <CameraSlider id="ascent-zoom" label="Ascent zoom" min={75} max={145} value={options.zoom}
        description={`${options.zoom}%`} change={(value) => { enable(); update("zoom", value); }} />
      <CameraSlider id="ascent-parallax" label="Background parallax" min={0} max={100} value={options.parallax}
        description={`${options.parallax}%`} change={(value) => { enable(); update("parallax", value); }} />
    </div>
    <CameraSelect id="ascent-duration" label="Transition duration" value={options.duration} change={(value) => update("duration", Number(value))}>
      {Object.entries(ascentDurations).map(([name, ms]) => <option key={ms} value={ms}>{name} · {ms.toLocaleString("en-US")} ms</option>)}
    </CameraSelect>
    <CameraSelect id="ascent-speed" label="Transition speed" value={options.speed} change={(value) => update("speed", Number(value))}>
      {[.5, .75, 1, 1.25, 1.5, 2].map((value) => <option key={value} value={value}>{value}×</option>)}
    </CameraSelect>
    <CameraSelect id="ascent-easing" label="Easing preset" value={options.easing} change={(value) => update("easing", value as AscentOptions["easing"])}>
      {Object.entries(ascentEasings).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </CameraSelect>
    <CameraSelect id="ascent-clouds" label="Cloud traversal" value={options.clouds} change={(value) => update("clouds", value as AscentOptions["clouds"])}>
      <option value="off">Off</option><option value="weather">Follow current weather</option><option value="curated">Curated cloud bank</option>
    </CameraSelect>
    <label className="parallax-control"><span>Show camera path</span>
      <input type="checkbox" role="switch" checked={options.guides} onChange={(event) => { enable(); update("guides", event.target.checked); }} />
    </label>
    <label className="parallax-control"><span>Reduced-motion preview</span>
      <input type="checkbox" role="switch" checked={mediaReduced || options.reduced} disabled={mediaReduced}
        onChange={(event) => update("reduced", event.target.checked)} />
    </label>
  </InspectorSection>;
}
