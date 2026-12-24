"use client";

import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { LightingClock } from "./clock";
import { bindAmbient, generateClouds, generateParticles, wildlifeTraits } from "./ambient-art";
import { bindFogBanks, FogBankDefinitions, FogBanks, fogAmounts, makeFogBanks, type CameraAtmosphere } from "./camera-fog";
import { ascentTarget, projectAscent, projectKinetic, type AscentOptions, type CinematicCamera } from "./cinematic-camera";
import type { KineticOptions } from "./kinetic-ascent";
import { bindFogBuffer } from "./fog-buffer";
import { PaintCadence } from "./frame-timing";
import { Foreground } from "./foreground";
import type { Journey } from "./journeys";
import { cssColor, evaluateLighting, mix, moonShape, ridgeLighting, tint, type LightingState } from "./lighting";
import { drawPoint, elevationZones, type MountainArchetype, type MountainGeometry } from "./main-mountain";
import { bindMountainLight, MainMountain, MountainOverlays, type MountainGuides } from "./main-mountain-renderer";
import { cameraTransform, mountainCamera, project, type CameraSettings } from "./mountain-camera";
import type { Palette } from "./palettes";
import type { LightingMode, Settings } from "./settings";
import { phaseBlend, revealPacing, revealPhase, type RevealOptions } from "./summit-reveal";
import { generateTerrain, seededRandom, worldSize, type Ridge } from "./terrain";
import type { WeatherOptions, WeatherRuntime } from "./weather";
import { weatherLighting } from "./weather-lighting";
import { Clouds, Precipitation, ValleyFog, WeatherDefinitions } from "./weather-markup";
import { lightValley } from "./expedition-light";
import { openingShot, type OpeningCamera } from "./opening";
import { OpeningForest } from "./opening-forest";
import { VerticalScene } from "./vertical-scene";
import type { GoatAnimation, GoatOptions } from "./goat-motion";
import { MountainGoat } from "./mountain-goat";
import { completionActorUnit, completionCamera, completionLedge, type CompletionCinematic, type CompletionOptions } from "./completion-cinematic";
import { traversalBiome, type TraversalTerrain } from "./vertical-terrain";
import { soften, traversalDetail, traversalFocus, traversalScale, unit, type TraversalOptions, type VerticalTraversal } from "./vertical-traversal";

type LandscapeProps = {
  expedition?: boolean;
  opening?: OpeningCamera;
  settings: Settings;
  palette: Palette;
  mode: LightingMode;
  journey: Journey;
  clock: LightingClock;
  reducedMotion: boolean;
  weather: WeatherRuntime;
  weatherOptions: WeatherOptions;
  moonWildlife: boolean;
  world: MountainGeometry;
  archetype: MountainArchetype;
  mountainVisible: boolean;
  camera: CameraSettings;
  cinematic: CinematicCamera;
  ascent: AscentOptions;
  reveal: RevealOptions;
  kinetic: KineticOptions;
  reviewCamera: boolean;
  guides: MountainGuides;
  preview: boolean;
  traversal?: VerticalTraversal;
  completion?: CompletionCinematic;
  completionOptions: CompletionOptions;
  completionSource: boolean;
  traversalTerrain: TraversalTerrain;
  traversalOptions: TraversalOptions;
  goat: GoatOptions;
  goatAnimation: GoatAnimation;
};

const wisps = [
  { x: 332, y: 328, span: 242, height: 6, opacity: 0.24 },
  { x: 660, y: 266, span: 164, height: 4, opacity: 0.29 },
  { x: 189, y: 408, span: 357, height: 9, opacity: 0.30 },
  { x: 520, y: 479, span: 290, height: 13, opacity: 0.37 },
  { x: 819, y: 409, span: 261, height: 8, opacity: 0.30 },
];
const traversalCloudAltitudes = [2670, 3130, 3670, 4200, 5570];
const arrivalRim = (altitude: number) => altitude * .42;

function generateStars(seed: string) {
  const random = seededRandom(`${seed}/stars/v2`);
  return Array.from({ length: 88 }, (_, index) => {
    const diamond = index % 17 === 9;
    return {
      x: 12 + random() * (worldSize - 24), y: 12 + random() * 495,
      size: diamond ? 2.05 + random() * 1.4 : 0.5 + random() ** 2 * 1.19,
      opacity: diamond ? 0.68 + random() * 0.16 : 0.29 + random() * 0.62,
      band: index % 3, diamond,
    };
  });
}

function useCamera(parallax: boolean) {
  const surface = useRef<SVGSVGElement>(null);
  const [viewport, setViewport] = useState({ width: 1440, height: 900 });
  const dimensions = useRef(viewport);

  useEffect(() => {
    const svg = surface.current!;
    const watcher = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width <= 0 || height <= 0 || (width === dimensions.current.width && height === dimensions.current.height)) return;
      dimensions.current = { width, height };
      setViewport(dimensions.current);
    });
    watcher.observe(svg);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    if (!parallax) return;
    const svg = surface.current!;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const center = () => {
      cancelAnimationFrame(frame);
      svg.style.setProperty("--camera-x", "0px");
      svg.style.setProperty("--camera-y", "0px");
    };
    const move = (event: PointerEvent) => {
      const target = event.target;
      if (motion.matches || document.hidden || !(target instanceof Element)) return;
      if (target.closest("[data-lab-ui]") || (event.pointerType === "touch" && !svg.contains(target))) return;
      const x = event.clientX;
      const y = event.clientY;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const { width, height } = dimensions.current;
        if (!width || !height) return;
        const positionX = (x / width - 0.5) * Math.min(61, 32 * height / width);
        const positionY = (y / height - 0.5) * 24;
        svg.style.setProperty("--camera-x", `${positionX}px`);
        svg.style.setProperty("--camera-y", `${positionY}px`);
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("blur", center);
    document.documentElement.addEventListener("pointerleave", center);
    document.addEventListener("visibilitychange", center);
    motion.addEventListener("change", center);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("blur", center);
      document.documentElement.removeEventListener("pointerleave", center);
      document.removeEventListener("visibilitychange", center);
      motion.removeEventListener("change", center);
      center();
    };
  }, [parallax]);
  return { surface, viewport, aspect: viewport.width / viewport.height };
}

const depthStyle = (depth: number) => ({ "--depth": depth }) as CSSProperties;

type Paint = Record<`--${string}`, string>;

function bindLighting(svg: SVGSVGElement) {
  const targets = new Map<string, ((value: string) => void)[]>();
  for (const property of ["transform", "opacity", "fill", "stop-color", "var"] as const) {
    for (const node of svg.querySelectorAll<SVGElement>(`[data-paint-${property}]`)) {
      const key = node.getAttribute(`data-paint-${property}`)!;
      const writes = targets.get(key) ?? [];
      writes.push((value) => node.style.setProperty(property === "var" ? key : property, value));
      targets.set(key, writes);
    }
  }
  return (paint: Paint, previous?: Paint) => {
    for (const key of Object.keys(paint) as (keyof Paint)[]) {
      const value = paint[key];
      if (value === previous?.[key]) continue;
      const writes = targets.get(key);
      if (writes) writes.forEach((write) => write(value));
      else svg.style.setProperty(key, value);
    }
  };
}

const number = (value: number) => value.toFixed(3);
const place = (x: number, y: number, scaleX: number, scaleY: number) =>
  `translate(${number(x)}px,${number(y)}px) scale(${number(scaleX)},${number(scaleY)})`;

function lightingPaint(state: LightingState, palette: Palette, terrain: Ridge[], aspect: number, portrait: number): Paint {
  const { sun, moon, mist } = state;
  const light = cssColor(state.sunColor);
  const lunar = cssColor(state.moonColor);
  const bodyX = (x: number) => (x + portrait * 0.12 * Math.sin(Math.PI * x)) * worldSize;
  const bodyY = (y: number) => (y - portrait * 0.076 * Math.sin(Math.PI * y)) * worldSize;
  const solarX = bodyX(sun.x);
  const solarY = bodyY(sun.y);
  const lunarX = bodyX(moon.x);
  const lunarY = bodyY(moon.y);
  const sunRadius = sun.radius * worldSize;
  const moonRadius = moon.radius * worldSize;
  const scatterY = Math.min(solarY + 51, 530 - portrait * 48);
  const solarBloom = 208 + sunRadius * 2.25;
  const lunarBloom = 138 + moonRadius * 2.35;
  const civilHorizon = Math.max(0, 1 - Math.abs(sun.altitude) * 2.45);
  const paint: Paint = {
    "--sky-top": cssColor(state.sky[0]),
    "--sky-middle": cssColor(state.sky[1]),
    "--sky-horizon": cssColor(state.sky[2]),
    "--mist": cssColor(mist),
    "--sun-color": light,
    "--sun-core": "#ffffee",
    "--moon-color": lunar,
    "--sun-position": place(solarX, solarY, sunRadius / aspect, sunRadius),
    "--moon-position": place(lunarX, lunarY, moonRadius / aspect, moonRadius),
    "--sun-bloom": place(solarX, solarY, solarBloom / aspect, solarBloom),
    "--moon-bloom": place(lunarX, lunarY, lunarBloom / aspect, lunarBloom),
    "--horizon-light": place(solarX, scatterY, (322 + portrait * 88), 113 + civilHorizon * 38),
    "--sun-visible": number(sun.visible),
    "--moon-visible": number(moon.visible),
    "--lunar-occlusion": number(Math.min(1, moon.visible * 2.6)),
    "--sun-glow": number(sun.glow),
    "--moon-glow": number(moon.glow),
    "--horizon-glow": number(sun.glow * civilHorizon * 0.86),
    "--stars": number(state.stars),
    "--wisps": number(mix(0.45, 0.93, state.ambient) * (0.48 + state.haze)),
  };
  for (let index = 0; index < 3; index++) {
    paint[`--star-band-${index}`] = number(0.92 + 0.065 * Math.sin(state.twinkleTime * (0.63 + index * 0.13) + index * 2.1));
  }
  terrain.forEach(({ depth, top }, index) => {
    const ridge = ridgeLighting(state, palette, depth);
    const valleyY = top + 93 + 24 * depth;
    paint[`--crest-${index}`] = ridge.crest;
    paint[`--slope-${index}`] = ridge.slope;
    paint[`--base-${index}`] = ridge.base;
    paint[`--trees-${index}`] = ridge.trees;
    if (index === terrain.length - 2) paint["--mountain-ground-slope"] = ridge.slope;
    if (index === terrain.length - 1) {
      paint["--mountain-ground-floor"] = ridge.base;
      paint["--mountain-ground-shade"] = ridge.trees;
    }
    if (index === 0) {
      paint["--solar-mist"] = ridge.sunMist;
      paint["--lunar-mist"] = ridge.moonMist;
    }
    paint[`--valley-${index}`] = number(ridge.valley);
    paint[`--solar-valley-${index}`] = number(ridge.sunMistOpacity);
    paint[`--lunar-valley-${index}`] = number(ridge.moonMistOpacity);
    paint[`--solar-valley-position-${index}`] = place(solarX, valleyY, 310 + depth * 110, 97 + 30 * depth);
    paint[`--lunar-valley-position-${index}`] = place(lunarX, valleyY - 18, 225 + depth * 80, 88 + 27 * depth);
  });
  return paint;
}

function darkSky(state: LightingState) {
  const [r, g, b] = tint(state.sky[0], state.sky[1], 0.38);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 136;
}

export const Landscape = memo(function Landscape({
  expedition, opening, settings, palette, mode, journey, clock, reducedMotion, weather, weatherOptions, moonWildlife,
  world: mainWorld, archetype, mountainVisible, camera, cinematic, ascent, reveal, kinetic, reviewCamera, guides, preview,
  traversal, traversalOptions, traversalTerrain, goat, goatAnimation, completion, completionOptions, completionSource,
}: LandscapeProps) {
  const id = useId();
  const { seed, layers, height, ruggedness, parallax } = settings;
  const { surface, viewport, aspect } = useCamera(parallax && !expedition && !ascent.reduced && !traversal);
  const fogSurface = useRef<HTMLCanvasElement>(null);
  const terrain = useMemo(() => generateTerrain({ seed, layers, height, ruggedness }, aspect),
    [seed, layers, height, ruggedness, aspect]);
  const mainCamera = useMemo(() => mountainCamera(mainWorld, camera, viewport), [mainWorld, camera, viewport]);
  const ledge = useMemo(() => completionLedge(mainWorld), [mainWorld]);
  const close = useMemo(() => completionCamera(mainWorld, viewport, ledge, 0, completionOptions),
    [mainWorld, viewport, ledge, completionOptions]);
  const usingAscent = mountainVisible && !reviewCamera && !traversal;
  const snowInView = usingAscent || completion ? Number.isFinite(mainWorld.snowFloor)
    : project(mainCamera, { x: 0, elevation: mainWorld.snowFloor }).y > -85;
  const cameraAtmosphere = useRef<CameraAtmosphere | undefined>(undefined);
  const ascentPath = useMemo(() => `M${Array.from({ length: 81 }, (_, i) => drawPoint(ascentTarget(mainWorld, i / 40))).join("L")}`,
    [mainWorld]);
  const stars = useMemo(() => generateStars(seed), [seed]);
  const clouds = useMemo(() => generateClouds(seed), [seed]);
  const particles = useMemo(() => generateParticles(seed), [seed]);
  const wildlife = useMemo(() => wildlifeTraits(seed), [seed]);
  const softFog = Boolean(traversal);
  const fogBanks = useMemo(() => makeFogBanks(seed, softFog), [seed, softFog]);
  const visibleStars = Math.round(stars.length * settings.stars / 100);
  const portrait = Math.min(1, Math.max(0, (1.15 - aspect) / 0.55));
  const lunar = moonShape(settings.moonPhase);
  const vegetation = weatherOptions.effects.vegetation ? (weatherOptions.overrides.vegetation ?? 100) / 100 : 0;
  const overlook = mountainVisible && reviewCamera && (camera.framing === "summit" || camera.framing === "ridge");
  const [initial] = useState(() => {
    const state = evaluateLighting(clock.getFrame(), journey, mode, palette, settings, reducedMotion);
    const base = weatherLighting(state, weather.getFrame().state);
    const lit = expedition ? lightValley(base, portrait) : base;
    return { paint: lightingPaint(lit, palette, terrain, aspect, portrait), dark: darkSky(lit) };
  });
  const previous = useRef<Paint>(initial.paint);

  useLayoutEffect(() => {
    const svg = surface.current!;
    if (completion) return;
    const worldGroups = svg.querySelectorAll<SVGGElement>("[data-mountain-camera], [data-mountain-guides], [data-ascent-path]");
    const mountains = svg.querySelectorAll("[data-ascent-snow]");
    const scenery = Array.from(svg.querySelectorAll<SVGGElement>("[data-elevation-layer]"), (node) => ({
      node, depth: Number(node.dataset.elevationLayer), foreground: node.hasAttribute("data-ascent-foreground"),
      cloudLayer: node.dataset.revealCloudLayer,
    }));
    const groundCover = svg.querySelector("[data-ground-cover]");
    const detail = svg.querySelector("[data-climb-detail]");
    const bands = svg.querySelectorAll("[data-climb-band]");
    const landmarks = svg.querySelector("[data-reveal-landmarks]");
    const flag = svg.querySelector("[data-reveal-flag]");
    const highlight = svg.querySelector("[data-reveal-highlight]");
    const route = svg.querySelector("[data-reveal-route]");
    const resetReveal = () => {
      landmarks?.setAttribute("display", "none");
      flag?.setAttribute("opacity", "0");
      highlight?.setAttribute("opacity", "0");
      route?.setAttribute("opacity", "0");
      delete svg.dataset.revealPhase;
    };
    if (!usingAscent) {
      cameraAtmosphere.current = undefined;
      delete svg.dataset.ascentPosition;
      delete svg.dataset.ascentElevation;
      delete svg.dataset.kineticVelocity;
      if (!traversal) delete svg.dataset.traversalAltitude;
      resetReveal();
      for (const group of worldGroups) group.setAttribute("transform", cameraTransform(mainCamera));
      for (const snow of mountains) snow.removeAttribute("display");
      groundCover?.removeAttribute("display");
      detail?.setAttribute("opacity", ".24");
      for (const band of bands) band.removeAttribute("display");
      for (const { node } of scenery) {
        node.removeAttribute("transform");
        node.removeAttribute("opacity");
      }
      return;
    }
    const labels = elevationZones.map(({ id, high }) => ({
      zone: svg.querySelector(`[data-zone-label="${id}"]`),
      anchor: svg.querySelector(`[data-route-anchor="${id}"]`),
      zonePoint: { x: mainWorld.bounds.left, elevation: high * mainWorld.height },
      anchorPoint: mainWorld.anchors[id],
    }));
    const marker = svg.querySelector("[data-ascent-target]");
    const base = mainWorld.anchors.base;
    const climbHeight = mainWorld.height - base.elevation;
    const reduced = reducedMotion || ascent.reduced;
    const timing = revealPacing[reveal.pacing];
    let wasRevealing = true;
    return cinematic.subscribeFrame((frame) => {
      const flight = frame.kinetic;
      const shot = frame.close ? projectKinetic(mainWorld, frame, viewport, kinetic.magnification, reveal)
        : projectAscent(mainWorld, frame, viewport, ascent.zoom, reveal);
      const transform = cameraTransform(shot);
      for (const group of worldGroups) group.setAttribute("transform", transform);
      const revealing = frame.position > 2;
      const progress = Math.max(0, frame.position - 2);
      const air = phaseBlend(progress, timing.cloud * .93, timing.emerge + .17);
      const climb = Math.max(air * .9, Math.min(1.13, (shot.target.elevation - base.elevation) / climbHeight), 0);
      const strength = ascent.parallax / 100;
      const drift = Math.max(-65, Math.min(65, (base.x - shot.target.x) / mainWorld.height * 124));
      const cloudCover = revealing ? weather.getFrame().state.cover : 0;
      const rush = flight && !flight.reduced ? Math.min(1, Math.max(0, flight.velocity / (mainWorld.height * .14))) * kinetic.atmosphere / 100 : 0;
      if (detail) {
        const detailOpacity = .11 + .21 * phaseBlend(shot.scale * mainWorld.height / shot.height, 2, 12);
        const opacity = detailOpacity.toFixed(3);
        if (detail.getAttribute("opacity") !== opacity) detail.setAttribute("opacity", opacity);
        for (let index = 0; index < bands.length; index++) {
          const { floor, ceiling } = mainWorld.strata[index];
          const visible = project(shot, { x: 0, elevation: ceiling }).y < 1040
            && project(shot, { x: 0, elevation: floor }).y > -40;
          const display = visible ? "inline" : "none";
          if (bands[index].getAttribute("display") !== display) bands[index].setAttribute("display", display);
        }
      }
      for (const { node, depth, foreground, cloudLayer } of scenery) {
        const cloudDrop = cloudLayer ? air * (85 + cloudCover * (cloudLayer === "back" ? 292 : 184))
          + rush * (cloudLayer === "front" ? 78 : 17) : 0;
        const drop = climb * 278 * strength * depth + cloudDrop + (foreground ? Math.max(0, climb - .16) * 335 : 0);
        const offset = `translate(${(drift * strength * depth).toFixed(2)} ${drop.toFixed(2)})`;
        if (node.getAttribute("transform") !== offset) node.setAttribute("transform", offset);
        if (foreground) {
          const opacity = Math.max(0, Math.min(1, 1 - (climb - .37) * 2.5)).toFixed(3);
          if (node.getAttribute("opacity") !== opacity) node.setAttribute("opacity", opacity);
        }
      }
      svg.dataset.ascentPosition = String(frame.position);
      svg.dataset.ascentElevation = (shot.target.elevation / mainWorld.height).toFixed(4);
      cameraAtmosphere.current = {
        elevation: climb, position: frame.position,
        clouds: revealing ? (reduced || reveal.reduced || !reveal.clouds ? "off" : "weather") : (reduced ? "off" : ascent.clouds),
      };
      if (flight) {
        svg.dataset.kineticVelocity = flight.velocity.toFixed(3);
        const elevation = flight.elevation / mainWorld.height;
        const lower = phaseBlend(.088 - Math.abs(elevation - .67), 0, .088) * .81;
        const upper = phaseBlend(.103 - Math.abs(elevation - .862), 0, .103);
        const bankElevation = (lower * .67 + upper * .862) / (lower + upper || 1);
        const cloudY = project(shot, { x: 0, elevation: bankElevation * mainWorld.height }).y;
        cameraAtmosphere.current.kinetic = { rush, curated: flight.curatedCloud,
          bank: Math.max(lower, upper), y: Math.max(-320, Math.min(1320, cloudY)) };
      } else if (svg.dataset.kineticVelocity !== undefined) delete svg.dataset.kineticVelocity;
      if (revealing) {
        if (landmarks?.getAttribute("display") === "none") landmarks.removeAttribute("display");
        const phase = revealPhase(progress, timing);
        if (svg.dataset.revealPhase !== phase) svg.dataset.revealPhase = phase;
        const bankY = (height: number) => project(shot, { x: 0, elevation: height * mainWorld.height }).y;
        cameraAtmosphere.current.reveal = {
          air, intensity: reveal.intensity / 100,
          crossing: phaseBlend(progress, timing.rise * .61, timing.rise + .08)
            * (1 - phaseBlend(progress, timing.cloud * .87, timing.emerge + .025)),
          distance: phaseBlend(progress, timing.recognition, timing.emerge) * .64 - .34,
          banks: [bankY(.055), bankY(.245), bankY(.455)],
        };
        const entry = phaseBlend(progress, timing.pullback * .55, timing.pullback);
        flag?.setAttribute("opacity", phaseBlend(progress, .008, timing.recognition).toFixed(3));
        route?.setAttribute("opacity", (entry * .63).toFixed(3));
        if (!reduced && !reveal.reduced && progress < timing.rise) {
          const acknowledgement = phaseBlend(progress, 0, timing.recognition * .65)
            * (1 - phaseBlend(progress, timing.recognition, timing.rise));
          highlight?.setAttribute("opacity", (acknowledgement * .57).toFixed(3));
        } else if (highlight?.getAttribute("opacity") !== "0") highlight?.setAttribute("opacity", "0");
      } else if (wasRevealing) resetReveal();
      if (reducedMotion && (revealing || wasRevealing)) weather.advance(0, weather.getFrame().progress);
      wasRevealing = revealing;
      const hideSnow = project(shot, { x: 0, elevation: mainWorld.snowFloor }).y < -95;
      for (const snow of mountains) {
        const display = hideSnow ? "none" : "inline";
        if (snow.getAttribute("display") !== display) snow.setAttribute("display", display);
      }
      const showGround = project(shot, { x: 0, elevation: mainWorld.ground.detailTop }).y < 1080 ? "inline" : "none";
      if (groundCover && groundCover.getAttribute("display") !== showGround) groundCover.setAttribute("display", showGround);
      if (marker) {
        marker.setAttribute("cx", String(shot.target.x));
        marker.setAttribute("cy", String(-shot.target.elevation));
      }
      const labelScale = `scale(${1000 / shot.width} ${1000 / shot.height})`;
      for (const { zone, anchor, zonePoint, anchorPoint } of labels) {
        if (zone) {
          const { x, y } = project(shot, zonePoint);
          zone.setAttribute("transform", `translate(${Math.max(24, x)} ${y}) ${labelScale}`);
        }
        if (anchor) {
          const { x, y } = project(shot, anchorPoint);
          anchor.setAttribute("transform", `translate(${x} ${y}) ${labelScale}`);
        }
      }
    });
  }, [surface, usingAscent, cinematic, ascent, reveal, kinetic, mainWorld, mainCamera, viewport, reducedMotion, guides, preview, snowInView,
    terrain, traversal, completion, weather, weatherOptions.effects.foreground]);

  useLayoutEffect(() => {
    if (!opening) return;
    const svg = surface.current!;
    const summit = svg.querySelector("[data-opening-mountain]")!;
    const trees = svg.querySelector("[data-opening-forest]")!;
    const camp = svg.querySelector("[data-completion-source]");
    return opening.subscribe((progress) => {
      const shot = openingShot(progress, aspect);
      summit.setAttribute("transform", shot.summit);
      summit.setAttribute("opacity", number(shot.wide));
      trees.setAttribute("transform", shot.trees);
      camp?.setAttribute("transform", shot.camp);
      camp?.setAttribute("opacity", number(shot.close));
    });
  }, [opening, aspect, traversal, surface]);

  useLayoutEffect(() => {
    if (!traversal) return;
    const svg = surface.current!;
    const sky = svg.querySelector("[data-traversal-sky]");
    const layers = [...svg.querySelectorAll<SVGGElement>("[data-elevation-layer]")].map((node) => ({
      node, depth: Number(node.dataset.elevationLayer), cloud: node.dataset.revealCloudLayer,
    }));
    const banks = [1004, 1120, 1240] as [number, number, number];
    const flight = { crossing: 0, y: 0, sea: 0, banks };
    const atmosphere: CameraAtmosphere = { elevation: 0, position: 0, clouds: "weather", traversal: flight };
    const scale = traversalScale(traversalOptions.scroll);
    let lastAltitude = NaN;
    let lastVelocity = NaN;
    return traversal.subscribe(({ altitude, velocity }) => {
      if (completion?.getFrame().mountain) return;
      if (altitude === lastAltitude && velocity === lastVelocity) return;
      lastAltitude = altitude;
      lastVelocity = velocity;
      const far = 1 - Math.exp(-altitude / 5400);
      const { cloud } = traversalBiome(altitude);
      const speed = reducedMotion ? 0 : unit(Math.abs(velocity) / 1500);
      let crossing = 0;
      let center = altitude;
      for (const height of traversalCloudAltitudes) {
        const weight = soften(1 - Math.abs(altitude - height) / 230);
        if (weight > crossing) { crossing = weight; center = height; }
      }
      flight.crossing = traversalOptions.cloud / 100 * crossing * cloud * (.50 + speed * .57);
      flight.y = traversalFocus + (altitude - center) * scale;
      flight.sea = soften((altitude - 4900) / 1100) * traversalOptions.cloud / 100;
      const seaDrop = Math.min(260, Math.max(0, altitude - 6000) * .067);
      banks[0] = 748 + seaDrop;
      banks[1] = 854 + seaDrop * .63;
      banks[2] = 955 + seaDrop * .48;
      atmosphere.elevation = far;
      cameraAtmosphere.current = atmosphere;
      for (const { node, depth, cloud } of layers) {
        const drop = far * 280 * depth * ascent.parallax / 100 + (cloud ? flight.sea * 170 * depth : 0);
        const offset = `translate(0 ${drop.toFixed(1)})`;
        if (node.getAttribute("transform") !== offset) node.setAttribute("transform", offset);
      }
      svg.dataset.traversalAltitude = altitude.toFixed(2);
      const skyDepth = Math.round(soften((altitude - 6500) / 2600) * 25) / 100;
      if (sky?.getAttribute("opacity") !== String(skyDepth)) sky?.setAttribute("opacity", String(skyDepth));
    });
  }, [ascent.parallax, reducedMotion, surface, traversal, traversalOptions.cloud, traversalOptions.scroll, completion]);

  useLayoutEffect(() => {
    if (!completion) return;
    const svg = surface.current!;
    const source = svg.querySelector<SVGGElement>("[data-completion-source]")!;
    const destination = svg.querySelector<SVGGElement>("[data-completion-mountain]")!;
    const mountain = destination.querySelector("[data-mountain-camera]")!;
    const cloud = svg.querySelector<SVGGElement>("[data-completion-cloud]")!;
    const sky = svg.querySelector("[data-traversal-sky]");
    const vapour = cloud.querySelector("[data-completion-vapour]")!;
    const layers = Array.from(svg.querySelectorAll<SVGGElement>("[data-elevation-layer]"), (node) => ({
      node, depth: Number(node.dataset.elevationLayer), cloud: node.dataset.revealCloudLayer,
    }));
    const banks = [0, 0, 0] as [number, number, number];
    const flight = { crossing: 0, y: 0, sea: 0, banks };
    const atmosphere: CameraAtmosphere = { elevation: 0, position: 0, clouds: "weather", traversal: flight };
    let previousShot = -1;
    let wasMountain: boolean | undefined;
    let previousCloudY = NaN;
    let previousCover = NaN;
    const unsubscribe = completion.subscribe((frame) => {
      if (svg.dataset.completionPhase !== frame.phase) svg.dataset.completionPhase = frame.phase;
      if (wasMountain !== frame.mountain) {
        source.setAttribute("visibility", frame.mountain ? "hidden" : "visible");
        destination.setAttribute("visibility", frame.mountain ? "visible" : "hidden");
        svg.dataset.completionRenderer = frame.mountain ? "mountain" : "traversal";
        wasMountain = frame.mountain;
      }
      if (previousCover !== frame.cover) {
        if (Boolean(previousCover) !== Boolean(frame.cover) || Number.isNaN(previousCover))
          cloud.setAttribute("display", frame.cover > 0 ? "inline" : "none");
        cloud.setAttribute("opacity", frame.cover.toFixed(3));
        previousCover = frame.cover;
      }
      if (frame.cover > 0 && previousCloudY !== frame.cloudY) {
        cloud.setAttribute("transform", `translate(0 ${frame.cloudY.toFixed(2)})`);
        vapour.setAttribute("transform", `translate(0 ${((frame.cloudY - 500) * .24).toFixed(2)})`);
        previousCloudY = frame.cloudY;
      }
      if (!frame.mountain) { previousShot = -1; return; }
      if (previousShot === frame.pullback) return;
      previousShot = frame.pullback;
      const shot = completionCamera(mainWorld, viewport, ledge, frame.pullback, completionOptions);
      mountain.setAttribute("transform", cameraTransform(shot));
      // At the cut, keep the shared backdrop at the traversal projection. The pullback then eases into a wider view.
      const far = 1 - Math.exp(-frame.destination / 5400);
      sky?.setAttribute("opacity", String(Math.round(soften((frame.destination - 6500) / 2600) * 25) / 100));
      const availableSea = soften((frame.destination - 4900) / 1100) * traversalOptions.cloud / 100;
      const drop = Math.min(260, Math.max(0, frame.destination - 6000) * .067);
      flight.sea = mix(availableSea, Math.max(availableSea, .7) * (.48 + completionOptions.density * .005), frame.pullback);
      banks[0] = mix(748 + drop, 706, frame.pullback);
      banks[1] = mix(854 + drop * .63, 820, frame.pullback);
      banks[2] = mix(955 + drop * .48, 949, frame.pullback);
      atmosphere.elevation = far;
      cameraAtmosphere.current = atmosphere;
      for (const { node, depth, cloud: cloudLayer } of layers) {
        const offset = far * 280 * depth * ascent.parallax / 100 * (1 - .32 * frame.pullback)
          + (cloudLayer ? flight.sea * 170 * depth : 0);
        node.setAttribute("transform", `translate(0 ${offset.toFixed(1)})`);
      }
    });
    return () => {
      unsubscribe();
      source.removeAttribute("visibility");
      delete svg.dataset.completionRenderer;
      delete svg.dataset.completionPhase;
    };
  }, [completion, completionOptions, ledge, mainWorld, viewport, surface, traversalOptions.cloud, ascent.parallax]);

  useLayoutEffect(() => {
    const svg = surface.current!;
    const query = new URLSearchParams(window.location.search);
    const fogBuffer = query.get("camera") !== "svg" && fogSurface.current
      ? bindFogBuffer(fogSurface.current, viewport.width, viewport.height) : undefined;
    svg.dataset.cameraRenderer = fogBuffer ? "canvas" : "svg";
    const ambient = bindAmbient(svg, clouds, terrain, particles, wildlife, aspect, portrait, viewport, query.get("particles") !== "svg");
    const cameraFog = bindFogBanks(svg, fogBanks, portrait, fogBuffer);
    const paintLighting = bindLighting(svg);
    const paintMountain = bindMountainLight(svg, archetype);
    const pennant = svg.querySelector("[data-reveal-pennant]");
    const completionCloud = svg.querySelector<SVGGElement>("[data-completion-cloud]");
    const cadence = new PaintCadence();
    const nearCadence = new PaintCadence();
    const rasterPixels = viewport.width * viewport.height * (window.devicePixelRatio || 1) ** 2;
    const mediumRate = rasterPixels >= 2_250_000 || (navigator.hardwareConcurrency || 8) < 6 ? 30 : 60;
    let lastPaint = -1;
    let previousPresentation = -1;
    let paintFps = 0;
    let clockFrame = clock.getFrame();
    let baseline = evaluateLighting(clockFrame, journey, mode, palette, settings, reducedMotion);
    let lastBaseline: LightingState | undefined;
    let lastWeather: ReturnType<WeatherRuntime["getFrame"]>["state"] | undefined;
    let state = baseline;
    let initialized = false;
    let lastAir = -1;
    let lastEcology: ReturnType<WeatherRuntime["getFrame"]>["state"] | undefined;
    let ecologySource: typeof lastEcology;
    const paintFog = (frame: ReturnType<WeatherRuntime["getFrame"]>) => {
      const fog = cameraFog(frame, weatherOptions, state, reducedMotion, cameraAtmosphere.current);
      if (cameraAtmosphere.current?.kinetic) cinematic.reportKineticCloud(fog.crossing);
      const cloud = fog.crossing.toFixed(3);
      if (svg.dataset.ascentCloud !== cloud) svg.dataset.ascentCloud = cloud;
      return fog;
    };
    return weather.subscribe((frame) => {
      const explicit = frame.presentation <= previousPresentation;
      previousPresentation = frame.presentation;
      const travel = traversal?.getFrame();
      const stagedWeather = Boolean(travel && viewport.width >= 760);
      const ambientRate = frame.quality === "high" ? 60 : frame.quality === "balanced" ? mediumRate : 30;
      const rateTarget = stagedWeather ? Math.min(ambientRate, 30) : ambientRate;
      const fullPaint = cadence.due(frame.presentation, rateTarget, explicit);
      const cameraCloud = travel && Math.abs(travel.velocity) > 400 && (cameraAtmosphere.current?.traversal?.crossing ?? 0) > .015;
      // Keep camera-relative mist responsive without repainting unrelated weather at the camera rate.
      const nearPaint = stagedWeather && nearCadence.due(frame.presentation, ambientRate, explicit);
      if (!fullPaint) {
        if (cameraCloud && nearPaint) paintFog(frame);
        return;
      }
      if (lastPaint >= 0 && frame.presentation > lastPaint) {
        const observed = 1 / (frame.presentation - lastPaint);
        paintFps = paintFps ? mix(paintFps, observed, 0.12) : observed;
      }
      lastPaint = frame.presentation;

      if (clockFrame !== clock.getFrame()) {
        clockFrame = clock.getFrame();
        baseline = evaluateLighting(clockFrame, journey, mode, palette, settings, reducedMotion);
      }
      const amounts = fogAmounts(frame, weatherOptions);
      const completionFrame = completion?.getFrame();
      const altitude = completionFrame?.mountain ? completionFrame.destination : travel?.altitude ?? 0;
      const air = Math.round((cameraAtmosphere.current?.reveal?.air ?? soften((altitude - 5300) / 3300) * .57) * 28) / 28;
      if (baseline !== lastBaseline || frame.state !== lastWeather || air !== lastAir) {
        const climate = frame.state;
        const groundLight = weatherLighting(baseline, climate);
        const sky = air ? weatherLighting(baseline, {
          ...climate, cover: climate.cover * (1 - .61 * air), fog: climate.fog * (1 - .60 * air),
          storm: climate.storm * (1 - .65 * air), rain: climate.rain * (1 - .65 * air),
        }) : groundLight;
        const light = air ? { ...sky, terrainWeather: groundLight.terrainWeather } : groundLight;
        state = { ...(expedition ? lightValley(light, portrait) : light), haze: Math.min(1, light.haze * amounts.distant / 0.68) };
        if (weatherOptions.profiling.lighting) {
          const paint = lightingPaint(state, palette, terrain, aspect, portrait);
          paintLighting(paint, initialized ? previous.current : undefined);
          if ((mountainVisible && (!traversal || opening)) || completion) {
            const overlappingPrecipitation = frame.state.rain + frame.state.snow > 1;
            paintMountain(state, explicit || !overlappingPrecipitation);
          }
          if (travel) {
            const night = `${Math.round((1 - state.ambient) * 61)}%`;
            if (svg.style.getPropertyValue("--climb-night") !== night) svg.style.setProperty("--climb-night", night);
          }
          if (completionCloud) {
            const lit = tint(tint(state.mist, state.sunColor, state.sun.glow * .25), state.moonColor, state.moon.glow * .33);
            svg.style.setProperty("--pass-cloud", cssColor(tint(state.sky[1], lit, .62)));
            svg.style.setProperty("--pass-cloud-light", cssColor(tint(lit, state.sky[2], .24)));
          }
          previous.current = paint;
          initialized = true;
          const tone = darkSky(state) ? "dark" : "light";
          if (svg.dataset.tone !== tone) svg.dataset.tone = tone;
        }
        lastBaseline = baseline;
        lastWeather = frame.state;
        lastAir = air;
      }
      if (svg.dataset.quality !== frame.quality) svg.dataset.quality = frame.quality;
      const rate = String(Math.round(paintFps));
      if (svg.dataset.paintFps !== rate) svg.dataset.paintFps = rate;
      if (pennant && cameraAtmosphere.current?.reveal) {
        const color = cssColor(tint(tint([106, 117, 143], [211, 143, 112], state.ambient), state.sunColor, state.sun.glow * .19));
        if (pennant.getAttribute("fill") !== color) pennant.setAttribute("fill", color);
        const sway = reducedMotion || reveal.reduced ? 0 : frame.windX * (4 + Math.sin(frame.elapsed * 3.8) * 3);
        const angle = `skewY(${sway.toFixed(2)})`;
        if (pennant.getAttribute("transform") !== angle) pennant.setAttribute("transform", angle);
      }
      let presentation = frame;
      if (travel) {
        const biome = traversalBiome(altitude);
        const snow = soften((altitude - 3540) / 930) * (1 - soften((altitude - 6200) / 2000));
        const leaves = soften(altitude / 300) * (1 - soften((altitude - 660) / 660));
        const localSnow = Math.max(frame.state.snow, Math.round(snow * 38) / 100);
        const localLeaves = Math.max(frame.state.leaves, Math.round(leaves * 38) / 100);
        if (ecologySource !== frame.state || lastEcology?.snow !== localSnow || lastEcology?.leaves !== localLeaves) {
          ecologySource = frame.state;
          lastEcology = localSnow === frame.state.snow && localLeaves === frame.state.leaves ? frame.state
            : { ...frame.state, snow: localSnow, leaves: localLeaves };
        }
        presentation = { ...frame, windX: frame.windX * (.83 + biome.wind * .55), state: lastEcology! };
      }
      const report = ambient(presentation, weatherOptions, state, reducedMotion, moonWildlife && weatherOptions.automatic, air,
        travel ? traversalDetail(travel.velocity) : undefined);
      const fog = paintFog(frame);
      if (state.haze > 0.025) report.active.push("distant haze");
      if (fog.active > 0 && amounts.foreground > 0.025) report.active.push("foreground fog");
      if (fog.occlusion > 0.025 || (fog.active > 0 && amounts.near > 0.025)) report.active.push("near-camera fog");
      weather.reportAmbient({ ...report, coverage: fog.occlusion, paintFps,
        systems: `SVG terrain${mountainVisible ? " + main mountain" : ""} · ${optionsName(svg.dataset.particleRenderer, weatherOptions.profiling.particles)} particles · ${optionsName(svg.dataset.cameraRenderer, weatherOptions.profiling.cameraFog)} camera fog` });
    });
  }, [clock, journey, mode, palette, settings, reducedMotion, terrain, aspect, portrait, surface,
    weather, weatherOptions, clouds, particles, wildlife, moonWildlife, fogBanks, viewport, archetype, mainWorld, mountainVisible,
    expedition, opening, snowInView, reveal.flag, reveal.reduced, cinematic, traversal, completion]);

  return <>
    <svg ref={surface} className="landscape" aria-hidden="true" viewBox="0 0 1000 1000"
      preserveAspectRatio="none" style={initial.paint as CSSProperties} data-tone={initial.dark ? "dark" : "light"}
      data-cinematic={usingAscent ? "true" : undefined} data-vertical-traversal={traversal ? "" : undefined}>
      <defs>
        {completion && <>
          <radialGradient id={`${id}-pass-core`}>
            <stop offset=".49" stopColor="var(--pass-cloud, #8296a9)" />
            <stop offset=".71" stopColor="var(--pass-cloud, #8296a9)" stopOpacity=".91" />
            <stop offset="1" stopColor="var(--pass-cloud, #8296a9)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}-pass-rim`}>
            <stop stopColor="var(--pass-cloud-light, #acb6bf)" stopOpacity=".78" />
            <stop offset=".54" stopColor="var(--pass-cloud-light, #acb6bf)" stopOpacity=".48" />
            <stop offset="1" stopColor="var(--pass-cloud-light, #acb6bf)" stopOpacity="0" />
          </radialGradient>
        </>}
        <WeatherDefinitions id={id} />
        <FogBankDefinitions id={id} soft={softFog} />
        <linearGradient id={`${id}-sky`} x2="0" y2="1">
          <stop stopColor="var(--sky-top)" data-paint-stop-color="--sky-top" />
          <stop offset="0.40" stopColor="var(--sky-middle)" data-paint-stop-color="--sky-middle" />
          <stop offset="0.64" stopColor="var(--sky-horizon)" data-paint-stop-color="--sky-horizon" />
        </linearGradient>
        {traversal && <linearGradient id={`${id}-traversal-sky`} x2="0" y2="1">
          <stop stopColor="#294d88" />
          <stop offset=".78" stopColor="#6481a4" stopOpacity="0" />
        </linearGradient>}
        {expedition && <>
          <radialGradient id={`${id}-scattering`}>
            <stop stopColor="#fffdda" stopOpacity=".56" />
            <stop offset=".28" stopColor="#ffedac" stopOpacity=".38" />
            <stop offset=".55" stopColor="#ffac66" stopOpacity=".17" />
            <stop offset="1" stopColor="#ff9066" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}-silver`}>
            <stop stopColor="#effcff" stopOpacity=".55" />
            <stop offset=".5" stopColor="#9dcbff" stopOpacity=".18" />
            <stop offset="1" stopColor="#808aff" stopOpacity="0" />
          </radialGradient>
        </>}
        <radialGradient id={`${id}-solar-glow`}>
          <stop stopColor="var(--sun-color)" stopOpacity="0.81" data-paint-stop-color="--sun-color" />
          <stop offset="0.32" stopColor="var(--sun-color)" stopOpacity="0.47" data-paint-stop-color="--sun-color" />
          <stop offset="0.68" stopColor="var(--sun-color)" stopOpacity="0.13" data-paint-stop-color="--sun-color" />
          <stop offset="1" stopColor="var(--sun-color)" stopOpacity="0" data-paint-stop-color="--sun-color" />
        </radialGradient>
        <radialGradient id={`${id}-lunar-glow`}>
          <stop stopColor="var(--moon-color)" stopOpacity="0.72" data-paint-stop-color="--moon-color" />
          <stop offset="0.51" stopColor="var(--moon-color)" stopOpacity="0.24" data-paint-stop-color="--moon-color" />
          <stop offset="1" stopColor="var(--moon-color)" stopOpacity="0" data-paint-stop-color="--moon-color" />
        </radialGradient>
        <linearGradient id={`${id}-disc`} x2="0.24" y2="1">
          <stop stopColor="var(--sun-core)" data-paint-stop-color="--sun-core" />
          <stop offset="1" stopColor={expedition ? "#fff6be" : "var(--sun-color)"} data-paint-stop-color={expedition ? undefined : "--sun-color"} />
        </linearGradient>
        <linearGradient id={`${id}-moon-disc`} x2="0.22" y2="1">
          <stop stopColor="#F3F1EC" /><stop offset="1" stopColor="var(--moon-color)" data-paint-stop-color="--moon-color" />
        </linearGradient>
        <radialGradient id={`${id}-wisp`}>
          <stop stopColor="var(--mist)" stopOpacity="0.77" data-paint-stop-color="--mist" />
          <stop offset="0.55" stopColor="var(--mist)" stopOpacity="0.31" data-paint-stop-color="--mist" />
          <stop offset="1" stopColor="var(--mist)" stopOpacity="0" data-paint-stop-color="--mist" />
        </radialGradient>
        <linearGradient id={`${id}-valley`} x2="0" y2="1">
          <stop stopColor="var(--mist)" stopOpacity="0" data-paint-stop-color="--mist" />
          <stop offset="0.58" stopColor="var(--mist)" stopOpacity="0.36" data-paint-stop-color="--mist" />
          <stop offset="1" stopColor="var(--mist)" stopOpacity="0" data-paint-stop-color="--mist" />
        </linearGradient>
        <radialGradient id={`${id}-solar-mist`}>
          <stop stopColor="var(--solar-mist)" stopOpacity="0.84" data-paint-stop-color="--solar-mist" />
          <stop offset="0.48" stopColor="var(--solar-mist)" stopOpacity="0.32" data-paint-stop-color="--solar-mist" />
          <stop offset="1" stopColor="var(--solar-mist)" stopOpacity="0" data-paint-stop-color="--solar-mist" />
        </radialGradient>
        <radialGradient id={`${id}-lunar-mist`}>
          <stop stopColor="var(--lunar-mist)" stopOpacity="0.77" data-paint-stop-color="--lunar-mist" />
          <stop offset="1" stopColor="var(--lunar-mist)" stopOpacity="0" data-paint-stop-color="--lunar-mist" />
        </radialGradient>
        <mask id={`${id}-star-occlusion`} maskUnits="userSpaceOnUse" x="-10" y="-10" width="1020" height="532">
          <rect x="-10" y="-10" width="1020" height="532" fill="white" />
          <circle r="1" style={{ transform: "var(--moon-position)" }} fill="black" opacity="var(--lunar-occlusion)"
            data-paint-transform="--moon-position" data-paint-opacity="--lunar-occlusion" />
        </mask>
        {terrain.map(({ top }, index) => (
          <linearGradient key={index} id={`${id}-ridge-${index}`} gradientUnits="userSpaceOnUse"
            x1="0" x2="0" y1={top} y2={top + 285}>
            <stop stopColor={`var(--crest-${index})`} data-paint-stop-color={`--crest-${index}`} />
            <stop offset="0.67" stopColor={`var(--slope-${index})`} data-paint-stop-color={`--slope-${index}`} />
            <stop offset="1" stopColor={`var(--base-${index})`} data-paint-stop-color={`--base-${index}`} />
          </linearGradient>
        ))}
      </defs>
      <rect width="1000" height="1000" fill={`url(#${id}-sky)`} />
      {traversal && <rect width="1000" height="1000" data-traversal-sky="" opacity="0" fill={`url(#${id}-traversal-sky)`} />}
      <g className="camera-layer" style={depthStyle(0.13)} pointerEvents="none">
        <g data-stars="" opacity="var(--stars)" data-paint-opacity="--stars" fill="#F4F0E6" mask={`url(#${id}-star-occlusion)`}>
          {[0, 1, 2].map((band) => <g key={band} opacity={`var(--star-band-${band})`} data-paint-opacity={`--star-band-${band}`}>
            {stars.slice(0, visibleStars).map(({ x, y, size, opacity, band: group, diamond }, index) => {
              if (group !== band) return null;
              const width = size / aspect;
              return diamond
                ? <path key={index} d={`M${x} ${y - size} l${width * 0.68} ${size} l${-width * 0.68} ${size} l${-width * 0.68} ${-size} Z`} opacity={opacity} />
                : <ellipse key={index} cx={x} cy={y} rx={width} ry={size} opacity={opacity} />;
            })}
          </g>)}
        </g>
        <circle r="1" style={{ transform: "var(--horizon-light)" }} fill={`url(#${id}-solar-glow)`} opacity="var(--horizon-glow)"
          data-paint-transform="--horizon-light" data-paint-opacity="--horizon-glow" />
        <circle r="1" style={{ transform: "var(--sun-bloom)" }} fill={`url(#${id}-solar-glow)`} opacity="var(--sun-glow)"
          data-paint-transform="--sun-bloom" data-paint-opacity="--sun-glow" />
        <g data-sun="" style={{ transform: "var(--sun-position)" }} opacity="var(--sun-visible)"
          data-paint-transform="--sun-position" data-paint-opacity="--sun-visible">
          <circle r="1" fill={`url(#${id}-disc)`} />
        </g>
        <circle r="1" style={{ transform: "var(--moon-bloom)" }} fill={`url(#${id}-lunar-glow)`} opacity="var(--moon-glow)"
          data-paint-transform="--moon-bloom" data-paint-opacity="--moon-glow" />
        <g data-moon="" style={{ transform: "var(--moon-position)" }} opacity="var(--moon-visible)"
          data-paint-transform="--moon-position" data-paint-opacity="--moon-visible">
          <circle r="1" fill="var(--moon-color)" opacity={lunar.illumination * (1 - lunar.illumination) * 0.3}
            data-paint-fill="--moon-color" />
          <path d={lunar.d} fill={`url(#${id}-moon-disc)`} />
        </g>
        {weatherOptions.effects.clouds && <g opacity="var(--wisps)" data-paint-opacity="--wisps">
          {wisps.map(({ x, y, span, height: wispHeight, opacity }) => (
            <ellipse key={x} cx={x} cy={y - portrait * 64} rx={span / 2} ry={wispHeight}
              fill={`url(#${id}-wisp)`} opacity={opacity} />
          ))}
        </g>}
      </g>
      <g data-elevation-layer=".29" data-reveal-cloud-layer="back">
        <g className="camera-layer" style={depthStyle(.13)} pointerEvents="none">
          <Clouds id={id} clouds={clouds} portrait={portrait} plane={mountainVisible ? "back" : "all"} />
        </g>
      </g>
      <g className="camera-layer" style={depthStyle(0.24)} fill="var(--weather-bird)" pointerEvents="none">
        <path data-wildlife="" d="" opacity="0" />
      </g>
      <Precipitation depth={0} />
      {terrain.map(({ depth, top, path, trees }, index) => (
        <g key={index} data-elevation-layer={0.22 + depth * 0.78}>
          <g className="camera-layer" style={depthStyle(0.22 + depth * 0.78)} pointerEvents="none">
            {index > 0 && <>
              <rect x="-100" y={top - 69} width="1200" height="223"
                fill={`url(#${id}-valley)`} opacity={`var(--valley-${index})`} data-paint-opacity={`--valley-${index}`} />
              <circle r="1" style={{ transform: `var(--solar-valley-position-${index})` }}
                fill={`url(#${id}-solar-mist)`} opacity={`var(--solar-valley-${index})`}
                data-paint-transform={`--solar-valley-position-${index}`} data-paint-opacity={`--solar-valley-${index}`} />
              <circle r="1" style={{ transform: `var(--lunar-valley-position-${index})` }}
                fill={`url(#${id}-lunar-mist)`} opacity={`var(--lunar-valley-${index})`}
                data-paint-transform={`--lunar-valley-position-${index}`} data-paint-opacity={`--lunar-valley-${index}`} />
            </>}
            {index > 0 && <ValleyFog id={id} index={index} />}
            <path d={path} fill={`url(#${id}-ridge-${index})`} data-ridge={index} />
            <g fill={`var(--trees-${index})`} data-paint-fill={`--trees-${index}`} data-tree-stand="">
              {trees.filter((tree) => tree.density < vegetation).map(({ path, x, y, band }, treeIndex) => (
                <path key={treeIndex} data-tree="" d={path} style={{
                  transformOrigin: `${x}px ${y}px`, transform: `skewX(var(--weather-sway-${band}, 0deg))`,
                }} />
              ))}
            </g>
            {index === Math.floor((terrain.length - 1) / 2) && <Precipitation depth={1} />}
          </g>
        </g>
      ))}
      {opening && <g data-opening-mountain="">
        <MainMountain world={mainWorld} camera={mainCamera} vegetation={weatherOptions.effects.vegetation}
          snowVisible={snowInView} ascent={false} flag={false} route={false} />
      </g>}
      {expedition && <g pointerEvents="none">
        <circle r="1" opacity="var(--sun-glow)" data-paint-opacity="--sun-glow" data-paint-transform="--sun-bloom" fill={`url(#${id}-scattering)`} />
        <circle r="1" opacity="var(--moon-glow)" data-paint-opacity="--moon-glow" data-paint-transform="--moon-bloom" fill={`url(#${id}-silver)`} />
      </g>}
      {traversal && <g key={opening ? "approach" : "climb"} data-completion-source="">{(!completion || completionSource) && <VerticalScene traversal={traversal} options={traversalOptions} terrain={traversalTerrain} aspect={aspect}
        reduced={reducedMotion} vegetation={weatherOptions.effects.vegetation} wildlife={weatherOptions.effects.wildlife}
        goat={goat} goatAnimation={goatAnimation} />}</g>}
      {completion ? <g data-completion-mountain="" visibility="hidden">
        <MainMountain world={mainWorld} camera={close} vegetation={weatherOptions.effects.vegetation}
          snowVisible={snowInView} ascent flag={false} route={false}>
          <g data-completion-ledge="" transform={`translate(${ledge.x} ${-ledge.elevation}) scale(${completionActorUnit(mainWorld)})`}>
            <path d="M-230 425Q-152 296-113 221Q-78 147-64 103Q-46 31-21 4Q4-8 31-1L68 7
              Q39 25 14 23Q-14 65-19 107Q-31 159-67 214Q-105 299-230 425Z"
              fill="#879ba8" data-mountain-paint="snowBase" opacity=".55" />
            <path d="M-119 231Q-76 146-64 103Q-49 40-26 11Q-7-7 21-2Q47-1 68 7
              Q35 12 2 9Q-25 18-42 81Q-62 150-119 231Z"
              fill="#d8e0e3" data-mountain-paint="snowTop" opacity=".78" />
            <g transform={`translate(0 ${-traversalFocus})`}>
              <MountainGoat traversal={completion.arrival} animation={goatAnimation} options={goat}
                rim={arrivalRim} originX={0} worldScale={1} reduced={reducedMotion || completionOptions.reduced} />
            </g>
          </g>
        </MainMountain>
      </g> : !opening && !traversal && mountainVisible && <MainMountain world={mainWorld} camera={mainCamera}
        vegetation={weatherOptions.effects.vegetation} snowVisible={snowInView} ascent={usingAscent} flag={reveal.flag} route={reveal.route} />}
      {(mountainVisible || traversal) &&
        <g data-elevation-layer=".76" data-reveal-cloud-layer="front">
          <g className="camera-layer" style={depthStyle(0.76)} pointerEvents="none" data-mountain-front-clouds="">
            <Clouds id={id} clouds={clouds} portrait={portrait} plane="front" />
          </g>
        </g>
      }
      <FogBanks id={id} banks={fogBanks} near={false} />
      {opening && <OpeningForest seed={seed} aspect={aspect} />}
      {!opening && !traversal && weatherOptions.effects.foreground && !(reviewCamera && mountainVisible && camera.framing === "summit") &&
        <g data-ascent-foreground="" data-elevation-layer="1.04">
          <g className="camera-layer" style={depthStyle(1.04)} data-paint-var={`--trees-${terrain.length - 1}`}>
            <g transform={overlook ? "translate(0 115)" : undefined}>
              <Foreground seed={seed} aspect={aspect} portrait={portrait} ridge={terrain.length - 1} />
            </g>
          </g>
        </g>
      }
      <g className="camera-layer" style={depthStyle(0.68)} fill="var(--weather-bird)" pointerEvents="none">
        <path data-wildlife="" d="" opacity="0" />
      </g>
      <Precipitation depth={2} />
      <FogBanks id={id} banks={fogBanks} near />
      {completion && <g data-completion-cloud="" display="none" pointerEvents="none">
        <ellipse cx="500" cy="0" rx="1810" ry="1540" fill={`url(#${id}-pass-core)`} />
        <g data-completion-vapour="" opacity={.39 + completionOptions.density * .006}>
          <ellipse cx="80" cy="340" rx="1050" ry="450" fill={`url(#${id}-pass-rim)`} />
          <ellipse cx="870" cy="520" rx="925" ry="375" fill={`url(#${id}-pass-rim)`} />
          <ellipse cx="650" cy="-735" rx="1290" ry="480" fill={`url(#${id}-pass-rim)`} />
        </g>
      </g>}
      {!traversal && mountainVisible && !preview && <MountainOverlays world={mainWorld} camera={mainCamera} guides={guides} />}
      {usingAscent && ascent.guides && !preview && <g className="camera-layer mountain-overlay" pointerEvents="none">
        <g data-ascent-path="" transform={cameraTransform(mainCamera)}>
          <path d={ascentPath} fill="none" stroke="#f5efe0" strokeWidth="2" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
          <circle data-ascent-target="" r="5" fill="#D59A85" stroke="#24343F" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </g>
      </g>}
    </svg>
    <canvas className="near-fog-buffer" ref={fogSurface} width={1} height={1} aria-hidden="true" />
  </>;
});

function optionsName(renderer: string | undefined, enabled: boolean) {
  return enabled ? renderer === "canvas" ? "Canvas" : "SVG" : "paused";
}
