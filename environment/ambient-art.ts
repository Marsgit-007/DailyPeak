import { clamp, cssColor, mix, tint, type LightingState } from "./lighting";
import { PaintCadence } from "./frame-timing";
import { seededRandom, type Ridge } from "./terrain";
import { intensityGain, smooth, type AmbientReport, type WeatherFrame, type WeatherOptions } from "./weather";
import { bindParticleBuffer, type ParticleStroke } from "./particle-buffer";

const format = (value: number) => value.toFixed(1);
const wrap = (value: number, span: number) => ((value % span) + span) % span;
const eased = (amount: number) => smooth(clamp(amount));
const transform = (x: number, y: number, width: number, height: number) =>
  `translate(${format(x)} ${format(y)}) scale(${format(width)} ${format(height)})`;

export type Cloud = {
  x: number; y: number; width: number; height: number; depth: number; threshold: number; phase: number; contour: string;
};

export function generateClouds(seed: string): Cloud[] {
  const random = seededRandom(`${seed}/clouds/v3`);
  return Array.from({ length: 15 }, (_, index) => {
    const depth = Math.floor(index / 5);
    const peak = -0.61 - random() * 0.27;
    const lip = -0.40 + random() * 0.36;
    const shoulder = 0.16 + random() * 0.37;
    return {
      x: (index % 5) * 270 - 40 + random() * 188, y: 73 + depth * 128 + random() * 80,
      width: 94 + 42 * depth + random() * 155, height: 24 + 16 * depth + random() * 37,
      depth, threshold: (index % 5) * 0.124 + depth * 0.043, phase: random() * 6.283,
      contour: `M-1 .09 C-.82 -.08 -.71 ${lip} -.49 ${lip} C-.31 ${lip} -.26 ${peak} -.04 ${peak} C.14 ${peak} .21 -.48 ${shoulder} -.44 C.63 -.41 .77 -.04 1 .06 C.70 .26 .43 .28 .20 .37 C-.15 .46 -.58 .19 -1 .09Z`,
    };
  });
}

type Particle = { x: number; y: number; speed: number; size: number; phase: number };
export type ParticleKind = "rain" | "snow" | "leaves";
export const particleKinds = ["rain", "snow", "leaves"] as const;
const capacities = { rain: 58, snow: 49, leaves: 10 };

type ParticlePools = Record<ParticleKind, Particle[][]>;

export function generateParticles(seed: string): ParticlePools {
  function pool(kind: ParticleKind) {
    const random = seededRandom(`${seed}/${kind}/v3`);
    return Array.from({ length: 3 }, () => Array.from({ length: capacities[kind] }, () => ({
      x: random() * 1160, y: random(), speed: random(), size: random(), phase: random() * 6.283,
    })));
  }
  return { rain: pool("rain"), snow: pool("snow"), leaves: pool("leaves") };
}

function particlePath(kind: ParticleKind, pool: Particle[], frame: WeatherFrame, depth: number, aspect: number,
  intensity: number, stroke?: ParticleStroke) {
  const { elapsed, driftX, driftY, windX, windY, density } = frame;
  const population = pool.length * density * intensity ** 0.72;
  const amount = Math.ceil(population);
  const velocity = kind === "rain" ? 340 + 204 * depth : kind === "snow" ? 46 + 34 * depth : 60 + 23 * depth;
  const drift = kind === "rain" ? 237 : kind === "snow" ? 139 : 160;
  const height = kind === "leaves" ? 568 : 1120;
  const upper = kind === "leaves" ? 475 : -60;
  let path = "";
  let visible = 0;
  let marks = 0;
  for (let i = 0; i < amount; i++) {
    const p = pool[i];
    const sway = kind === "rain" ? 0 : Math.sin(p.phase + elapsed * (0.28 + p.speed * 0.75)) * (kind === "snow" ? 37 : 59);
    const originX = kind === "leaves" ? (p.x < 580 ? 23 + p.x * 0.48 : 665 + (p.x - 580) * 0.48) : p.x;
    const x = wrap(originX + (driftX * drift + sway) / aspect, 1160) - 80;
    const y = wrap(p.y * height + elapsed * velocity * mix(0.62, 1.38, p.speed) + driftY * drift * 0.28, height) + upper;
    const alive = clamp(population - i);
    const edge = eased((x + 74) / 74) * eased((1074 - x) / 74) * (kind === "leaves" ? eased((y - upper) / 68) : 1);
    if (edge < 0.012) continue;
    marks++;
    if (x >= 0 && x <= 1000 && y >= 0 && y <= 1000 && alive > 0.15) visible++;
    const origin = stroke ? "" : `M${format(x)} ${format(y)}`;
    if (kind === "rain") {
      const tail = (15 + p.size * 26) * (0.68 + depth * 0.27) * alive * edge;
      const slant = tail * (windX * 0.73 + 0.018) / (aspect * (1 + windY * 0.24));
      if (stroke) stroke.rain(x, y, slant, tail);
      else path += `${origin}l${format(-slant)} ${format(-tail)}`;
    } else if (kind === "snow") {
      const radius = (1.65 + p.size ** 1.38 * 4.25) * (0.53 + depth * 0.31) * alive * edge;
      const width = radius / aspect;
      if (stroke) stroke.snow(x, y, width, radius);
      else path += `${origin}a${format(width)} ${format(radius)} 0 1 0 ${format(width * 2)} 0a${format(width)} ${format(radius)} 0 1 0 ${format(-width * 2)} 0`;
    } else {
      const width = (2.6 + p.size * 4) * (0.63 + Math.abs(Math.sin(elapsed * 1.4 + p.phase))) * alive * edge / aspect;
      if (stroke) stroke.leaf(x, y, width);
      else path += `${origin}q${format(width)} -3 ${format(width * 1.9)} 1q${format(-width)} 6 ${format(-width * 1.9)} -1Z`;
    }
  }
  return { path, visible, marks };
}

export function wildlifeTraits(seed: string) {
  const rng = seededRandom(`${seed}/wildlife/v3`);
  return Array.from({ length: 5 }, () => ({ offset: rng(), lift: rng(), size: rng() }));
}

function wildlifePath(frame: WeatherFrame, traits: ReturnType<typeof wildlifeTraits>, aspect: number, moonJourney: boolean, portrait: number) {
  const forced = frame.event?.kind === "wildlife" ? frame.event : null;
  const interval = mix(66, 25, frame.state.wildlife);
  const cycle = Math.floor(frame.elapsed / interval);
  const start = 2.8 + traits[cycle % traits.length].offset * 5.4;
  const time = wrap(frame.elapsed, interval);
  const lone = !forced && cycle % 3 === 1;
  const duration = lone ? 6.8 : 10.6;
  const progress = forced ? (forced.age + 0.68) / 7.5 : moonJourney ? (frame.progress - 0.36) / 0.33 : (time - start) / duration;
  const near = !!forced || (!moonJourney && cycle % 3 === 2);
  if (progress <= 0 || progress >= 1 || (!forced && frame.state.wildlife < 0.07)) return { path: "", opacity: 0, count: 0, near };
  const reverse = forced ? forced.variant % 2 === 1 : !moonJourney && cycle % 2 === 1;
  const across = reverse ? 1 - progress : progress;
  const centerX = mix(-70, 1145, across);
  const centerY = (near ? 390 : 318) - portrait * 55 - Math.sin(Math.PI * progress) * (near ? 97 : 44)
    + Math.sin(progress * 6.5 + traits[0].lift) * 27;
  const budget = forced ? 5 : moonJourney ? 4 : 5;
  let count = 0;
  const path = traits.slice(0, lone && !moonJourney ? 1 : budget).map(({ lift, size, offset }, index) => {
    const sign = reverse ? -1 : 1;
    const trail = (offset * 14 + index * (near ? 37 : 25)) / Math.max(0.63, aspect);
    const x = centerX - trail * sign;
    const y = centerY + lift * 10 + [0, 16, -10, 31, -21][index];
    const scale = (near ? 1.45 : 0.78) * (0.65 + size * 0.61);
    const wing = (near ? 15 : 9) * scale;
    const flap = (2.1 + Math.sin(frame.elapsed * (6.1 + lift) + offset * 9) * 5.4) * scale;
    const point = (dx: number, dy: number) => `${format(x + dx / aspect)} ${format(y + dy)}`;
    if (x > 0 && x < 1000) count++;
    return `M${point(-wing, -flap)} Q${point(-wing * 0.47, -flap - 4 * scale)} ${point(-scale, -scale)}
      Q${point(wing * 0.56, -flap - 5 * scale)} ${point(wing, -flap - scale)}
      Q${point(wing * 0.53, -flap + 2 * scale)} ${point(scale * 2.4, scale * 0.3)}
      L${point(scale * 6 * sign, scale * 1.1)} ${point(scale * 2.2 * sign, scale * 2.6)}
      Q${point(-scale * 1.5, scale * 3.4)} ${point(-wing * 0.33, -flap + 2 * scale)}Z`;
  }).join("");
  return { path, count, near, opacity: eased(progress * 20) * eased((1 - progress) * 12) * (forced ? 1 : 0.54 + frame.state.wildlife * 0.46) };
}

export function bindAmbient(svg: SVGSVGElement, clouds: Cloud[], terrain: Ridge[], pools: ParticlePools,
  traits: ReturnType<typeof wildlifeTraits>, aspect: number, portrait: number,
  viewport: { width: number; height: number }, useCanvas: boolean) {
  const cloudElements = Array.from(svg.querySelectorAll<SVGElement>("[data-cloud]"))
    .sort((a, b) => Number(a.dataset.cloud) - Number(b.dataset.cloud));
  const fogElements = [...svg.querySelectorAll<SVGElement>("[data-weather-fog]")];
  const particles = [...svg.querySelectorAll<SVGPathElement>("[data-particles]")];
  const canvases = useCanvas ? [...svg.querySelectorAll<HTMLCanvasElement>("[data-particle-plane]")]
    .map((canvas, depth) => bindParticleBuffer(canvas, viewport.width, viewport.height, depth)) : [];
  const buffers = canvases.length === 3 && canvases.every((buffer) => buffer !== undefined)
    ? canvases : [];
  svg.dataset.particleRenderer = buffers.length ? "canvas" : "svg";
  const particleGroups = [...svg.querySelectorAll<SVGGElement>("[data-particle-group]")];
  const cloudPaint = [...svg.querySelectorAll<SVGElement>("[data-cloud-paint]")];
  const valleyPaint = [...svg.querySelectorAll<SVGElement>("[data-valley-paint]")];
  const treeStands = [...svg.querySelectorAll<SVGGElement>("[data-tree-stand]")];
  const foreground = svg.querySelector<SVGGElement>("[data-foreground]");
  const birds = [...svg.querySelectorAll<SVGPathElement>("[data-wildlife]")];
  const storm = svg.querySelector<SVGElement>("[data-storm]")!;
  const deck = svg.querySelector<SVGElement>("[data-cloud-deck]")!;
  const put = (element: SVGElement, property: string, value: string) => {
    if (element.style.getPropertyValue(property) !== value) element.style.setProperty(property, value);
  };
  let lastLight: LightingState | undefined;
  let lastClimate: WeatherFrame["state"] | undefined;
  let nextSway = -1;
  let previousFrozen: boolean | undefined;
  const driftCadence = new PaintCadence();
  let rainColor = "";
  let snowColor = "";
  let birdColor = "";

  function opacity(element: SVGElement, value: number) {
    const next = value.toFixed(3);
    if (element.getAttribute("opacity") !== next) element.setAttribute("opacity", next);
  }

  function move(element: SVGElement, value: string) {
    if (element.getAttribute("transform") !== value) element.setAttribute("transform", value);
  }

  return (frame: WeatherFrame, options: WeatherOptions, light: LightingState, reduced: boolean, moonJourney: boolean,
    aboveClouds = 0, traversalDetail?: number): AmbientReport => {
    const { state, elapsed, driftX, cloudDrift, windX, quality } = frame;
    const { effects } = options;
    const cloudMotion = reduced ? 0 : cloudDrift;
    if (light !== lastLight || state !== lastClimate) {
      const front = tint(tint(light.sky[1], light.sunColor, light.sun.glow * 0.37), light.moonColor, light.moon.glow * 0.32);
      const shadow = cssColor(tint(tint(light.sky[0], [46, 57, 83], state.storm * 0.42),
        [83, 104, 119], (state.rain + state.snow) * 0.26));
      const fogColor = cssColor(tint(tint(light.mist, light.sunColor, light.sun.glow * 0.38), light.moonColor, light.moon.glow * 0.44));
      const cloudColor = cssColor(tint(front, [251, 246, 230], 0.13 + light.ambient * 0.27));
      for (const node of cloudPaint) {
        put(node, "--weather-cloud-light", cloudColor);
        put(node, "--weather-cloud-shadow", shadow);
      }
      for (const node of valleyPaint) put(node, "--weather-fog", fogColor);
      rainColor = cssColor(tint([213, 233, 244], [162, 188, 205], light.ambient * 0.45));
      snowColor = cssColor(tint([249, 250, 248], front, 0.11));
      birdColor = cssColor(tint([160, 171, 199], [31, 43, 55], clamp(light.ambient * 1.9)));
      if (!buffers.length) for (const node of particleGroups) {
        put(node, "--weather-rain", rainColor);
        put(node, "--weather-snow", snowColor);
      }
      lastLight = light;
      lastClimate = state;
    }
    const swayFrozen = reduced || !options.profiling.vegetation;
    if (traversalDetail === undefined || frame.presentation >= nextSway || swayFrozen !== previousFrozen) {
      nextSway = frame.presentation + .12;
      previousFrozen = swayFrozen;
      for (let band = 0; band < 3; band++) {
        const sway = swayFrozen ? 0 : -windX * (1.8 + band * 1.42) * (0.77 + 0.23 * Math.sin(elapsed * (0.91 + band * 0.27) + band));
        const value = traversalDetail === undefined ? sway.toFixed(2) : (sway * traversalDetail).toFixed(1);
        for (const stand of treeStands) put(stand, `--weather-sway-${band}`, `${value}deg`);
        if (foreground) {
          const bend = swayFrozen ? 0 : -windX * (8.8 + band * 5.4) * (0.73 + 0.27 * Math.sin(elapsed * (1.7 + band * 0.36) + band));
          put(foreground, `--near-sway-${band}`, `${bend.toFixed(2)}deg`);
          put(foreground, `--grass-sway-${band}`, `${(bend * 1.65).toFixed(2)}deg`);
        }
      }
    }

    // The camera moves the cloud planes every frame. Their much slower ambient drift can tick separately.
    if (traversalDetail === undefined || viewport.width < 760 || driftCadence.due(frame.presentation, 20)) {
      opacity(deck, effects.clouds ? eased((state.cover - 0.48) / 0.49) * state.cloudOpacity * (0.35 + state.storm * 0.20) : 0);
      opacity(storm, effects.clouds ? state.storm * 0.73 : 0);
      if (state.storm > 0.002 && effects.clouds) move(storm, `translate(${format(Math.sin(cloudMotion * 0.062) * 95)} 0)`);
      clouds.forEach(({ x, y, width, height, depth, threshold, phase }, index) => {
        const element = cloudElements[index];
        const qualityWeight = index % 5 === 4 ? clamp((frame.density - 0.45) / 0.25) : 1;
        const life = reduced ? 1 : 0.91 + 0.09 * Math.sin(elapsed * 0.118 + phase);
        const density = effects.clouds ? eased((state.cover - threshold) * 2.45) * life * state.cloudOpacity * qualityWeight : 0;
        opacity(element, density * (depth === 0 ? 0.82 : 0.97));
        if (density < 0.002) return;
        const travel = cloudMotion * (33 + depth * 38) + Math.sin(phase + cloudMotion * 0.16) * 23;
        const px = wrap(x + travel + 490, 1980) - 490;
        const py = y - portrait * (22 + depth * 22) + Math.sin(frame.driftY * 0.24) * state.cloudSpeed * 24;
        move(element, transform(px, py, width * (1 + portrait * 0.22), height * mix(0.76, 1.43, state.cover)));
      });
      fogElements.forEach((element) => {
        const index = Number(element.dataset.weatherFog);
        const { top, depth } = terrain[index];
        const strength = effects.fog ? state.fog * (0.82 - depth * 0.40) : 0;
        opacity(element, strength);
        if (strength < 0.002) return;
        const x = 540 + Math.sin(index * 2.27 + driftX * (0.30 + depth * 0.36) + elapsed * 0.035) * (195 + depth * 120);
        const y = top + mix(124, 29, state.fogHeight) + 18 * Math.sin(1.9 * index + frame.driftY * 0.15);
        move(element, transform(x, y, 550 + depth * 160, mix(76, 157, state.fogHeight)));
      });
    }
    const counts: AmbientReport["counts"] = { rain: 0, snow: 0, leaves: 0, wildlife: 0 };
    const hasParticles = options.profiling.particles && ((effects.rain && state.rain > 0.003)
      || (effects.snow && state.snow > 0.003) || (effects.leaves && state.leaves > 0.003));
    const totals = [0, 0, 0];
    for (const buffer of buffers) buffer!.begin(quality, hasParticles);
    particles.forEach((element) => {
      const kind = element.dataset.particles as ParticleKind;
      const depth = Number(element.dataset.particleDepth);
      const altitudeGain = 1 - aboveClouds * (kind === "leaves" ? .85 : .15 + depth * .31);
      const intensity = options.profiling.particles && effects[kind] ? state[kind] * altitudeGain : 0;
      const buffer = buffers[depth];
      const strength = intensity ** 0.61 * (kind === "rain" ? 0.92 : kind === "snow" ? 0.94 : 0.91)
        * mix(0.56, 1, depth / 2) * (reduced ? 0.80 : 1);
      if (!buffer) opacity(element, strength);
      const { path, visible, marks } = intensity > 0.003
        ? particlePath(kind, pools[kind][depth], frame, depth, aspect, intensity, buffer?.path())
        : { path: "", visible: 0, marks: 0 };
      if (strength > 0.04) counts[kind] += visible;
      if (buffer && marks) {
        buffer.draw(kind, kind === "rain" ? rainColor : kind === "snow" ? snowColor : "#D79E78", strength);
        totals[depth] += marks;
      } else if (!buffer && element.getAttribute("d") !== path) element.setAttribute("d", path);
    });
    buffers.forEach((buffer, depth) => buffer!.count(totals[depth]));
    const flightDetail = frame.event?.kind === "wildlife" ? 1 : traversalDetail ?? 1;
    const flight = flightDetail > .03 && (!reduced || frame.event?.kind === "wildlife") && effects.wildlife && options.intensity > 0
      ? wildlifePath(frame, traits, aspect, moonJourney, portrait) : { path: "", opacity: 0, count: 0, near: false };
    const birdOpacity = flight.opacity * flightDetail * (frame.event?.kind === "wildlife"
      ? intensityGain(options.intensity) : mix(0.47, 1, light.ambient));
    birds.forEach((bird, index) => {
      const path = flight.near === (index === 1) ? flight.path : "";
      opacity(bird, path ? birdOpacity : 0);
      if (path && bird.getAttribute("fill") !== birdColor) bird.setAttribute("fill", birdColor);
      if (bird.getAttribute("d") !== path) bird.setAttribute("d", path);
    });
    counts.wildlife = birdOpacity > 0.06 ? flight.count : 0;
    const active = (["rain", "snow", "leaves", "wildlife"] as const).filter((kind) => counts[kind] > 0).map(String);
    if (effects.clouds && state.cover > 0.025) active.push("clouds");
    if (effects.fog && state.fog > 0.025) active.push("valley mist");
    if (!reduced && Math.hypot(windX, frame.windY) > 0.12) active.push("wind");
    return { counts, active, coverage: 0 };
  };
}
