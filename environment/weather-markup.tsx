import type { Cloud } from "./ambient-art";
import { particleKinds } from "./ambient-art";
import { particleMargin, particleSpan } from "./particle-buffer";

export function WeatherDefinitions({ id }: { id: string }) {
  return <>
    <radialGradient id={`${id}-cloud-edge`} data-cloud-paint="" cy="0.44" fy="0.29" r="0.62">
      <stop stopColor="var(--weather-cloud-light)" stopOpacity="0.90" />
      <stop offset="0.52" stopColor="var(--weather-cloud-light)" stopOpacity="0.66" />
      <stop offset="0.79" stopColor="var(--weather-cloud-shadow)" stopOpacity="0.51" />
      <stop offset="1" stopColor="var(--weather-cloud-shadow)" stopOpacity="0" />
    </radialGradient>
    <radialGradient id={`${id}-cloud-bank`} data-cloud-paint="">
      <stop stopColor="var(--weather-cloud-shadow)" stopOpacity="0.75" />
      <stop offset="0.58" stopColor="var(--weather-cloud-shadow)" stopOpacity="0.46" />
      <stop offset="1" stopColor="var(--weather-cloud-shadow)" stopOpacity="0" />
    </radialGradient>
    <radialGradient id={`${id}-weather-fog`} data-valley-paint="">
      <stop stopColor="var(--weather-fog)" stopOpacity="0.92" />
      <stop offset="0.47" stopColor="var(--weather-fog)" stopOpacity="0.47" />
      <stop offset="1" stopColor="var(--weather-fog)" stopOpacity="0" />
    </radialGradient>
    <radialGradient id={`${id}-storm-shafts`} data-cloud-paint="" data-valley-paint="" cy="0.34" fy="0.29" r="0.63">
      <stop stopColor="var(--weather-cloud-shadow)" stopOpacity="0.65" />
      <stop offset="0.46" stopColor="var(--weather-cloud-shadow)" stopOpacity="0.36" />
      <stop offset="1" stopColor="var(--weather-cloud-shadow)" stopOpacity="0" />
    </radialGradient>
  </>;
}

export function Clouds({ id, clouds, portrait, plane = "all" }: {
  id: string; clouds: Cloud[]; portrait: number; plane?: "back" | "front" | "all";
}) {
  const offset = portrait * 57;
  return <>
    {plane !== "front" && <g data-cloud-deck="" opacity="0">
      <ellipse cx="575" cy={122 - offset} rx="795" ry="210" fill={`url(#${id}-cloud-bank)`} />
      <ellipse cx="153" cy={229 - offset} rx="525" ry="143" fill={`url(#${id}-cloud-bank)`} />
    </g>}
    {clouds.map(({ contour, depth }, index) => {
      // Keep one crossing cloud close to the rock. The rest retain their depth and drift behind it.
      const near = depth === 2 && index % 5 === 1;
      return (plane === "all" || (near ? plane === "front" : plane === "back")) && (
        <g key={index} data-cloud={index} opacity="0">
          {depth > 0 && plane !== "front" && <ellipse cx="0.06" cy="0.04" rx="1.22" ry={0.78 + depth * 0.06}
            fill={`url(#${id}-cloud-bank)`} />}
          <path d={contour} fill={`url(#${id}-cloud-edge)`} />
        </g>
      );
    })}
    {plane !== "front" && <g data-storm="" opacity="0">
      <g transform={`translate(797 ${384 - offset}) skewX(10)`} fill={`url(#${id}-storm-shafts)`}>
        <ellipse cx="-35" cy="-8" rx="134" ry="179" />
        <ellipse cx="49" cy="9" rx="86" ry="153" opacity="0.63" />
      </g>
      <ellipse cx="793" cy={262 - offset} rx="275" ry="83" fill={`url(#${id}-cloud-bank)`} />
    </g>}
  </>;
}

export function ValleyFog({ id, index }: { id: string; index: number }) {
  return <ellipse rx="1" ry="1" data-weather-fog={index} fill={`url(#${id}-weather-fog)`} opacity="0" />;
}

export function Precipitation({ depth }: { depth: number }) {
  return <g pointerEvents="none" data-particle-group="">
    <foreignObject x={-particleMargin} y={-particleMargin} width={particleSpan} height={particleSpan}
      className="particle-plane" pointerEvents="none">
      <canvas data-particle-plane={depth} width={1} height={1} aria-hidden="true" />
    </foreignObject>
    {particleKinds.map((kind) => <path key={kind} data-particles={kind} data-particle-depth={depth}
      opacity="0" d="" fill={kind === "rain" ? "none" : kind === "snow" ? "var(--weather-snow)" : "#D79E78"}
      stroke={kind === "rain" ? "var(--weather-rain)" : undefined}
      strokeWidth={kind === "rain" ? 0.91 + depth * 0.45 : undefined} strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
  </g>;
}
