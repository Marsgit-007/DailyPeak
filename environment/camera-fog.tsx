import { clamp, cssColor, mix, tint, type LightingState } from "./lighting";
import { seededRandom } from "./terrain";
import { intensityGain, smooth, weatherEventLength, type WeatherFrame, type WeatherOptions } from "./weather";
import type { bindFogBuffer } from "./fog-buffer";

type Bank = { center: number; rise: number; breadth: number; phase: number; soft: boolean;
  lobes: { x: number; y: number; rx: number; ry: number }[] };

export function makeFogBanks(seed: string, soft = false): Bank[] {
  const random = seededRandom(`${seed}/camera-fog/v1`);
  return Array.from({ length: 6 }, (_, index) => ({
    soft,
    center: [210, 700, 1070, 310, 800, 1160][index],
    rise: [506, 715, 853, 225, 528, 811][index] + (random() - 0.5) * 105,
    breadth: 0.88 + random() * 0.25,
    phase: random() * Math.PI * 2,
    lobes: Array.from({ length: 5 }, (_, layer) => ({
      x: (layer - 2) * (soft ? 214 : 188) + (random() - 0.5) * 140,
      y: (random() - 0.5) * (soft ? 247 : 172),
      rx: 270 + random() * (soft ? 235 : 180),
      ry: (soft ? 92 : 130) + random() * (soft ? 154 : 132),
    })),
  }));
}

export function FogBankDefinitions({ id, soft }: { id: string; soft: boolean }) {
  return <radialGradient id={`${id}-volumetric-fog`} data-fog-paint="">
    <stop stopColor="var(--camera-fog-color)" stopOpacity={soft ? .82 : .99} />
    <stop offset="0.36" stopColor="var(--camera-fog-color)" stopOpacity={soft ? .56 : .88} />
    <stop offset="0.67" stopColor="var(--camera-fog-color)" stopOpacity={soft ? .19 : .42} />
    <stop offset="1" stopColor="var(--camera-fog-color)" stopOpacity="0" />
  </radialGradient>;
}

export function FogBanks({ id, banks, near }: { id: string; banks: Bank[]; near: boolean }) {
  return <g pointerEvents="none" data-fog-layer={near ? "near" : "foreground"}>
    {banks.slice(near ? 3 : 0, near ? 6 : 3).map(({ lobes }, index) =>
      <g key={index} data-fog-bank={index + (near ? 3 : 0)} opacity="0" fill={`url(#${id}-volumetric-fog)`}>
        {lobes.map(({ x, y, rx, ry }, layer) => (
          <ellipse key={layer} cx={x} cy={y} rx={rx} ry={ry} opacity={layer % 2 ? 0.77 : 0.88} />
        ))}
      </g>)}
  </g>;
}

export function fogAmounts(frame: WeatherFrame, options: WeatherOptions) {
  const fog = options.fogLayers;
  const gain = intensityGain(options.intensity);
  return {
    distant: (fog.distant / 100) * gain / intensityGain(50),
    valley: options.effects.fog ? frame.state.fog : 0,
    foreground: clamp(fog.foreground === null ? frame.state.fog * 0.36 : fog.foreground / 100 * gain),
    near: fog.nearEnabled && options.profiling.cameraFog
      ? clamp(fog.near === null ? frame.state.fog * 0.22 : fog.near / 100 * gain) : 0,
  };
}

const wrap = (value: number, period: number) => ((value % period) + period) % period;
const ease = (value: number) => smooth(clamp(value));
const fmt = (value: number) => value.toFixed(1);
const valleyCenters = [245, 790, 560] as const;

export type CameraAtmosphere = {
  elevation: number; position: number; clouds: "off" | "weather" | "curated";
  kinetic?: { rush: number; curated: boolean; bank: number; y: number };
  traversal?: { crossing: number; y: number; sea: number; banks: readonly [number, number, number] };
  reveal?: { crossing: number; distance: number; intensity: number; air: number; banks: [number, number, number] };
};

export function bindFogBanks(svg: SVGSVGElement, banks: Bank[], portrait: number, buffer?: ReturnType<typeof bindFogBuffer>) {
  const elements = [...svg.querySelectorAll<SVGGElement>("[data-fog-bank]")];
  const gradient = svg.querySelector<SVGRadialGradientElement>("[data-fog-paint]")!;
  let previousColor = "";
  return (frame: WeatherFrame, options: WeatherOptions, state: LightingState, reduced: boolean, camera?: CameraAtmosphere) => {
    const { foreground, near } = fogAmounts(frame, options);
    const { scale, speed, turbulence, coverage, lighting, nearEnabled } = options.fogLayers;
    const event = frame.event;
    const cue = event && (event.kind === "fogBank" || event.kind === "passCloud" || event.kind === "emerge")
      && nearEnabled && options.profiling.cameraFog ? event : null;
    const progress = cue ? clamp((cue.age + 0.38) / weatherEventLength[cue.kind]) : 0;
    const eventOpacity = Math.min(0.985, intensityGain(options.intensity) * 1.13);
    const climb = camera?.elevation ?? 0;
    const cloudHeight = camera?.clouds === "curated" ? 1.38 : 1.08 + frame.state.fogHeight * .71;
    const cloudDistance = (camera?.position ?? 0) - cloudHeight;
    const cloudStrength = camera?.clouds === "curated" ? .75
      : clamp((frame.state.cover - .47) * 1.26 + frame.state.fog * .54) * .62;
    const reveal = camera?.reveal;
    const flight = camera?.kinetic;
    const traversal = camera?.traversal;
    const climate = clamp((frame.state.cover - .29) * .83 + frame.state.fog * .83 + frame.state.storm * .18);
    const crossing = !reduced && camera && camera.clouds !== "off" && nearEnabled && options.profiling.cameraFog
      ? traversal ? (options.effects.fog ? traversal.crossing : 0)
        : flight ? (options.effects.fog ? flight.rush * flight.bank
        * (flight.curated || camera.clouds === "curated" ? 1.14 : cloudStrength) : 0)
        : reveal ? (options.effects.fog ? reveal.crossing * reveal.intensity * climate : 0)
        : cloudStrength * ease(1 - Math.abs(cloudDistance) / .36) : 0;
    const lit = tint(tint(state.mist, state.sunColor, clamp(state.sun.glow * 0.71)),
      state.moonColor, clamp(state.moon.glow * 0.88 + (1 - state.ambient) * 0.14));
    const neutral = tint([117, 132, 158], [226, 228, 218], state.ambient);
    const litFog = tint(neutral, lit, lighting / 100);
    const color = cssColor(traversal ? tint(litFog, state.sky[1], .25) : litFog);
    if (previousColor !== color) {
      gradient.style.setProperty("--camera-fog-color", color);
      previousColor = color;
    }
    buffer?.begin(frame.quality);
    let active = 0;
    let occlusion = 0;
    for (const [index, bank] of banks.entries()) {
      const element = elements[index];
      const nearLayer = index >= 3;
      const size = mix(0.56, 1.38, scale / 100) * bank.breadth;
      const fullness = coverage / 100;
      const tempo = speed / 100;
      const motion = reduced ? 0 : frame.elapsed * tempo;
      const pulse = reduced ? 0 : turbulence / 100;
      const wind = reduced ? 0 : frame.driftX * (nearLayer ? 152 : 62) * tempo;
      const wobble = Math.sin(motion * (0.18 + index * 0.026) + bank.phase) * pulse;
      let width = size * (0.67 + fullness * 0.55) * (nearLayer ? 1.29 : 0.95);
      let height = size * (0.74 + fullness * 0.42) * (nearLayer ? 1.55 : 0.66);
      const margin = width * 920 + 95;
      let x = wrap(bank.center + wind + (nearLayer ? 15 : 6) * motion + wobble * 100 + margin, 1000 + 2 * margin) - margin;
      let y = bank.rise + 54 * wobble + Math.sin(frame.driftY * 0.37 + bank.phase) * 55 * tempo;
      let strength = (nearLayer ? near : foreground) * (0.92 + wobble * 0.17);
      if (!nearLayer) {
        y += climb * 284;
        if (reveal && options.effects.fog) {
          y = mix(y, reveal.banks[index] + wobble * 60, reveal.air);
          x = mix(x, valleyCenters[index] + wobble * 96 + Math.sin(frame.driftX * .72 + bank.phase) * 112, reveal.air * .62);
          width *= 1 + reveal.air * (index === 1 ? .52 : .25);
          height *= 1 - reveal.air * (index === 2 ? .27 : .14);
          strength = Math.max(strength, climate * reveal.air * (.17 + reveal.intensity * .39) * (1 - index * .19));
        }
        if (traversal && options.effects.fog) {
          y = mix(y, traversal.banks[index] + wobble * 44, traversal.sea);
          x = mix(x, valleyCenters[index] + wobble * 65, traversal.sea * .75);
          width *= 1 + traversal.sea * .52;
          height *= 1 - traversal.sea * (index === 0 ? .08 : .24);
          strength = Math.max(strength, traversal.sea * (.56 - index * .095));
        }
      } else if (reveal) {
        y += reveal.air * 530;
        strength *= 1 - reveal.air * .84;
      }
      if (nearLayer && crossing > .002) {
        const rank = index - 3;
        const bankX = traversal ? 210 + rank * 310 + wobble * 165 : 290 + rank * 210 + wobble * 130;
        x = mix(x, bankX, crossing);
        const bankY = traversal ? 640 + (traversal.y - 640) * (.72 + rank * .20) + (rank - 1) * 164
          : flight ? 500 + (flight.y - 500) * (.66 + rank * .17) + (rank - 1) * 195
          : 210 + rank * 265 + (reveal?.distance ?? cloudDistance) * 1240;
        y = mix(y, bankY, Math.min(1, crossing * 1.8));
        width *= 1 + crossing * .54;
        height *= 1 + crossing * (traversal ? .48 + rank * .14 : .72);
        strength = Math.max(strength, crossing * (1 - Math.abs(rank - 1) * (traversal ? .30 : .12)));
      }
      if (nearLayer && cue) {
        const rank = index - 3;
        const phase = cue.kind === "emerge" ? ease(progress) : progress;
        const travel = (cue.kind === "passCloud" ? 2800 : 2640) * phase;
        x = 500 + cue.direction * (travel - 1280 + (rank - 1) * 145) + wobble * 75;
        y = 162 + rank * 330 + wobble * 39 - portrait * 26;
        width = Math.max(1.33, width) * (1 + fullness * 0.24);
        height = Math.max(1.74, height);
        if (cue.kind === "emerge") {
          x = mix(244 + rank * 251, x, phase * 0.65);
          y += 880 * phase;
        }
        const envelope = cue.kind === "emerge"
          ? (1 - ease((progress - 0.59) / 0.41))
          : ease(progress / 0.19) * (1 - ease((progress - 0.70) / 0.30));
        strength = Math.max(strength * (1 - envelope * 0.4), envelope * eventOpacity);
      }
      const alpha = clamp(strength * fullness ** 0.61);
      const buffered = nearLayer && buffer;
      if (!buffered) {
        const opacity = alpha.toFixed(3);
        if (element.getAttribute("opacity") !== opacity) element.setAttribute("opacity", opacity);
      }
      if (alpha < 0.004) continue;
      const sx = width * (1 + wobble * 0.07);
      const sy = height * (1 - wobble * 0.08);
      if (buffered) {
        if (x > -920 * sx && x < 1000 + 920 * sx && y > -400 * sy && y < 1000 + 400 * sy)
          buffer.draw(bank, x, y, sx, sy, alpha, color);
      } else {
        const transform = `translate(${fmt(x)} ${fmt(y)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`;
        if (element.getAttribute("transform") !== transform) element.setAttribute("transform", transform);
      }
      if (x > -720 * width && x < 1000 + 720 * width && y < 1150) {
        active++;
        if (nearLayer && x > 53 && x < 947 && y > -190 && y < 980) occlusion = Math.max(occlusion, alpha);
      }
    }
    return { active, occlusion, crossing };
  };
}
