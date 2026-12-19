"use client";

import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { LightingClock } from "./clock";
import { bindAmbient, generateClouds, generateParticles, wildlifeTraits } from "./ambient-art";
import { bindFogBanks, FogBankDefinitions, FogBanks, fogAmounts, makeFogBanks } from "./camera-fog";
import { bindFogBuffer } from "./fog-buffer";
import { PaintCadence } from "./frame-timing";
import { Foreground } from "./foreground";
import type { Journey } from "./journeys";
import { cssColor, evaluateLighting, mix, moonShape, ridgeLighting, tint, type LightingState } from "./lighting";
import { generateMountain, type MountainSpec } from "./main-mountain";
import { bindMountainLight, MainMountain, MountainOverlays, type MountainGuides } from "./main-mountain-renderer";
import { mountainCamera, project, type CameraSettings } from "./mountain-camera";
import type { Palette } from "./palettes";
import type { LightingMode, Settings } from "./settings";
import { generateTerrain, seededRandom, worldSize, type Ridge } from "./terrain";
import type { WeatherOptions, WeatherRuntime } from "./weather";
import { weatherLighting } from "./weather-lighting";
import { Clouds, Precipitation, ValleyFog, WeatherDefinitions } from "./weather-markup";

type LandscapeProps = {
  settings: Settings;
  palette: Palette;
  mode: LightingMode;
  journey: Journey;
  clock: LightingClock;
  reducedMotion: boolean;
  weather: WeatherRuntime;
  weatherOptions: WeatherOptions;
  moonWildlife: boolean;
  mountain: MountainSpec;
  mountainVisible: boolean;
  camera: CameraSettings;
  guides: MountainGuides;
  preview: boolean;
};

const wisps = [
  { x: 332, y: 328, span: 242, height: 6, opacity: 0.24 },
  { x: 660, y: 266, span: 164, height: 4, opacity: 0.29 },
  { x: 189, y: 408, span: 357, height: 9, opacity: 0.30 },
  { x: 520, y: 479, span: 290, height: 13, opacity: 0.37 },
  { x: 819, y: 409, span: 261, height: 8, opacity: 0.30 },
];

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
  const solarBloom = 148 + sunRadius * 1.75;
  const lunarBloom = 68 + moonRadius * 2.05;
  const civilHorizon = Math.max(0, 1 - Math.abs(sun.altitude) * 2.45);
  const paint: Paint = {
    "--sky-top": cssColor(state.sky[0]),
    "--sky-middle": cssColor(state.sky[1]),
    "--sky-horizon": cssColor(state.sky[2]),
    "--mist": cssColor(mist),
    "--sun-color": light,
    "--sun-core": cssColor(tint([255, 250, 233], state.sunColor, 0.27)),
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
  settings, palette, mode, journey, clock, reducedMotion, weather, weatherOptions, moonWildlife,
  mountain, mountainVisible, camera, guides, preview,
}: LandscapeProps) {
  const id = useId();
  const { seed, layers, height, ruggedness, parallax } = settings;
  const { surface, viewport, aspect } = useCamera(parallax);
  const fogSurface = useRef<HTMLCanvasElement>(null);
  const terrain = useMemo(() => generateTerrain({ seed, layers, height, ruggedness }, aspect),
    [seed, layers, height, ruggedness, aspect]);
  const mainWorld = useMemo(() => generateMountain(mountain), [mountain]);
  const mainCamera = useMemo(() => mountainCamera(mainWorld, camera, viewport), [mainWorld, camera, viewport]);
  const snowInView = project(mainCamera, { x: 0, elevation: mainWorld.snowFloor }).y > -85;
  const stars = useMemo(() => generateStars(seed), [seed]);
  const clouds = useMemo(() => generateClouds(seed), [seed]);
  const particles = useMemo(() => generateParticles(seed), [seed]);
  const wildlife = useMemo(() => wildlifeTraits(seed), [seed]);
  const fogBanks = useMemo(() => makeFogBanks(seed), [seed]);
  const visibleStars = Math.round(stars.length * settings.stars / 100);
  const portrait = Math.min(1, Math.max(0, (1.15 - aspect) / 0.55));
  const lunar = moonShape(settings.moonPhase);
  const vegetation = weatherOptions.effects.vegetation ? (weatherOptions.overrides.vegetation ?? 100) / 100 : 0;
  const farFoothill = terrain.at(-2)!;
  const valleyBank = mountainVisible && camera.framing === "full";
  const valleyFloor = project(mainCamera, { x: 0, elevation: -.018 * mainWorld.height }).y;
  const overlook = mountainVisible && (camera.framing === "summit" || camera.framing === "ridge");
  const [initial] = useState(() => {
    const state = evaluateLighting(clock.getFrame(), journey, mode, palette, settings, reducedMotion);
    const lit = weatherLighting(state, weather.getFrame().state);
    return { paint: lightingPaint(lit, palette, terrain, aspect, portrait), dark: darkSky(lit) };
  });
  const previous = useRef<Paint>(initial.paint);

  useLayoutEffect(() => {
    const svg = surface.current!;
    const query = new URLSearchParams(window.location.search);
    const fogBuffer = query.get("camera") !== "svg" && fogSurface.current
      ? bindFogBuffer(fogSurface.current, viewport.width, viewport.height) : undefined;
    svg.dataset.cameraRenderer = fogBuffer ? "canvas" : "svg";
    const ambient = bindAmbient(svg, clouds, terrain, particles, wildlife, aspect, portrait, viewport, query.get("particles") !== "svg");
    const cameraFog = bindFogBanks(svg, fogBanks, portrait, fogBuffer);
    const paintLighting = bindLighting(svg);
    const paintMountain = bindMountainLight(svg, mountain.archetype);
    const cadence = new PaintCadence();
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
    return weather.subscribe((frame) => {
      const explicit = frame.presentation <= previousPresentation;
      previousPresentation = frame.presentation;
      const rateTarget = frame.quality === "high" ? 60 : frame.quality === "balanced" ? mediumRate : 30;
      if (!cadence.due(frame.presentation, rateTarget, explicit)) return;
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
      if (baseline !== lastBaseline || frame.state !== lastWeather) {
        const light = weatherLighting(baseline, frame.state);
        state = { ...light, haze: Math.min(1, light.haze * amounts.distant / 0.68) };
        if (weatherOptions.profiling.lighting) {
          const paint = lightingPaint(state, palette, terrain, aspect, portrait);
          paintLighting(paint, initialized ? previous.current : undefined);
          if (mountainVisible) {
            const overlappingPrecipitation = frame.state.rain + frame.state.snow > 1;
            paintMountain(state, explicit || !overlappingPrecipitation);
          }
          previous.current = paint;
          initialized = true;
          const tone = darkSky(state) ? "dark" : "light";
          if (svg.dataset.tone !== tone) svg.dataset.tone = tone;
        }
        lastBaseline = baseline;
        lastWeather = frame.state;
      }
      if (svg.dataset.quality !== frame.quality) svg.dataset.quality = frame.quality;
      const rate = String(Math.round(paintFps));
      if (svg.dataset.paintFps !== rate) svg.dataset.paintFps = rate;
      const report = ambient(frame, weatherOptions, state, reducedMotion, moonWildlife && weatherOptions.automatic);
      const fog = cameraFog(frame, weatherOptions, state, reducedMotion);
      if (state.haze > 0.025) report.active.push("distant haze");
      if (fog.active > 0 && amounts.foreground > 0.025) report.active.push("foreground fog");
      if (fog.occlusion > 0.025 || (fog.active > 0 && amounts.near > 0.025)) report.active.push("near-camera fog");
      weather.reportAmbient({ ...report, coverage: fog.occlusion, paintFps,
        systems: `SVG terrain${mountainVisible ? " + main mountain" : ""} · ${optionsName(svg.dataset.particleRenderer, weatherOptions.profiling.particles)} particles · ${optionsName(svg.dataset.cameraRenderer, weatherOptions.profiling.cameraFog)} camera fog` });
    });
  }, [clock, journey, mode, palette, settings, reducedMotion, terrain, aspect, portrait, surface,
    weather, weatherOptions, clouds, particles, wildlife, moonWildlife, fogBanks, viewport, mountain, mountainVisible, snowInView]);

  return <>
    <svg ref={surface} className="landscape" aria-hidden="true" viewBox="0 0 1000 1000"
      preserveAspectRatio="none" style={initial.paint as CSSProperties} data-tone={initial.dark ? "dark" : "light"}>
      <defs>
        <WeatherDefinitions id={id} />
        <FogBankDefinitions id={id} />
        <linearGradient id={`${id}-sky`} x2="0" y2="1">
          <stop stopColor="var(--sky-top)" data-paint-stop-color="--sky-top" />
          <stop offset="0.40" stopColor="var(--sky-middle)" data-paint-stop-color="--sky-middle" />
          <stop offset="0.64" stopColor="var(--sky-horizon)" data-paint-stop-color="--sky-horizon" />
        </linearGradient>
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
          <stop offset="1" stopColor="var(--sun-color)" data-paint-stop-color="--sun-color" />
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
        <Clouds id={id} clouds={clouds} portrait={portrait} plane={mountainVisible ? "back" : "all"} />
      </g>
      <g className="camera-layer" style={depthStyle(0.24)} fill="var(--weather-bird)" pointerEvents="none">
        <path data-wildlife="" d="" opacity="0" />
      </g>
      <Precipitation depth={0} />
      {terrain.map(({ depth, top, path, trees }, index) => (
        <g key={index} className="camera-layer" style={depthStyle(0.22 + depth * 0.78)} pointerEvents="none">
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
      ))}
      {mountainVisible && <>
        <MainMountain world={mainWorld} camera={mainCamera} vegetation={weatherOptions.effects.vegetation} snowVisible={snowInView} />
        {valleyBank && <g className="camera-layer" style={depthStyle(0.98)} pointerEvents="none">
          <path d={farFoothill.path} transform={`translate(0 ${valleyFloor - farFoothill.top - 32})`} fill={`url(#${id}-ridge-${terrain.length - 2})`} />
        </g>}
        <g className="camera-layer" style={depthStyle(0.76)} pointerEvents="none" data-mountain-front-clouds="">
          <Clouds id={id} clouds={clouds} portrait={portrait} plane="front" />
        </g>
      </>}
      <FogBanks id={id} banks={fogBanks} near={false} />
      {weatherOptions.effects.foreground && <g className="camera-layer" style={depthStyle(1.04)}
        data-paint-var={`--trees-${terrain.length - 1}`}>
        <g transform={overlook ? "translate(0 115)" : undefined}>
          <Foreground seed={seed} aspect={aspect} portrait={portrait} ridge={terrain.length - 1} />
        </g>
      </g>}
      <g className="camera-layer" style={depthStyle(0.68)} fill="var(--weather-bird)" pointerEvents="none">
        <path data-wildlife="" d="" opacity="0" />
      </g>
      <Precipitation depth={2} />
      <FogBanks id={id} banks={fogBanks} near />
      {mountainVisible && !preview && <MountainOverlays world={mainWorld} camera={mainCamera} guides={guides} />}
    </svg>
    <canvas className="near-fog-buffer" ref={fogSurface} width={1} height={1} aria-hidden="true" />
  </>;
});

function optionsName(renderer: string | undefined, enabled: boolean) {
  return enabled ? renderer === "canvas" ? "Canvas" : "SVG" : "paused";
}
