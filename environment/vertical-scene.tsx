import { memo, useId, useLayoutEffect, useRef } from "react";
import { MountainGoat } from "./mountain-goat";
import type { GoatAnimation, GoatOptions } from "./goat-motion";
import { bufferedTraversalWindow, sectionMetres, sectionPaint, sectionSlots, traversalBiome,
  traversalWindow, type TerrainWindow, type TraversalTerrain } from "./vertical-terrain";
import { altitudeZones, blend, soften, traversalDetail, traversalFocus, traversalScale, unit, type TraversalOptions, type VerticalTraversal } from "./vertical-traversal";
const slots = Array.from({ length: sectionSlots }, (_, index) => index);
const finePaint = ["pine", "grass", "flowers", "wildlife"] as const;
const structurePaint = sectionPaint.filter((part) => part !== "edge" && !finePaint.some((detail) => detail === part));
const localPaint = [...structurePaint, ...finePaint];
const slotFor = (section: number) => section % sectionSlots;

const paint = {
  edge: "var(--climb-middle)", wall: "var(--climb-face)", buttress: "var(--climb-relief)",
  relief: "var(--climb-shadow)", shelf: "var(--climb-shelf)", snow: "var(--climb-snow)",
  pine: "var(--climb-pine)", grass: "var(--climb-grass)", flowers: "#e8c582", water: "none",
  ice: "var(--climb-ice)", wildlife: "var(--climb-pine)",
};

export const VerticalScene = memo(function VerticalScene({ traversal, options, terrain, aspect, reduced, vegetation, wildlife, goat, goatAnimation }:
  { traversal: VerticalTraversal; options: TraversalOptions; terrain: TraversalTerrain; aspect: number; reduced: boolean;
    vegetation: boolean; wildlife: boolean; goat: GoatOptions; goatAnimation: GoatAnimation }) {
  const root = useRef<SVGSVGElement>(null);
  const id = useId();
  const width = aspect * 1000;
  const scale = traversalScale(options.scroll);
  const portrait = 1 - unit((aspect - .67) / .82);
  // The same world origin stays at a fixed screen column for the entire traversal.
  const foregroundX = width * blend(.50, .48, portrait);

  useLayoutEffect(() => {
    const scene = root.current!;
    const sections = [...scene.querySelectorAll<SVGGElement>("[data-traversal-section]")].map((node) => ({
      node, paths: [...node.querySelectorAll("path")], index: Infinity, visible: !node.hasAttribute("data-section-hidden"),
    }));
    const middle = [...scene.querySelectorAll<SVGPathElement>("[data-traversal-middle]")].map((node) => ({
      node, index: Infinity, visible: !node.hasAttribute("data-section-hidden"),
    }));
    const foregroundPlane = scene.querySelector<SVGGElement>("[data-traversal-foreground-plane]")!;
    const middlePlane = scene.querySelector("[data-traversal-middle-plane]")!;
    const camp = scene.querySelector<SVGGElement>("[data-traversal-camp]")!;
    const footing = scene.querySelector<SVGGElement>("[data-traversal-footing]");
    const rim = terrain.rim;
    let palette = "";
    let detailOpacity = foregroundPlane.dataset.detail === "hidden" ? 0 : NaN;
    const resident: [TerrainWindow | undefined, TerrainWindow | undefined] = [undefined, undefined];
    const middleX = foregroundX + width * .08;
    const middleScale = scale * .62;
    const campX = foregroundX + rim(0) * scale;
    const setSectionVisibility = (slot: { node: Element; visible: boolean }, visible: boolean) => {
      if (slot.visible === visible) return;
      slot.visible = visible;
      slot.node.toggleAttribute("data-section-hidden", !visible);
    };
    const setWindow = (plane: 0 | 1, view: TerrainWindow, lead: TerrainWindow, ascending: boolean) => {
      const current = resident[plane];
      if (current && current.first <= Math.min(view.first, lead.first) && current.last >= Math.max(view.last, lead.last)) {
        return current.last - current.first + 1;
      }
      const { first, last } = bufferedTraversalWindow(view, lead, ascending);
      if (current?.first === first && current.last === last) return last - first + 1;
      resident[plane] = { first, last };
      const pool = plane === 0 ? sections : middle;
      for (const slot of pool) setSectionVisibility(slot, slot.index >= first && slot.index <= last);
      for (let index = first; index <= last; index++) {
        if (plane === 1) {
          const slot = middle[slotFor(index)];
          if (slot.index !== index) {
            slot.index = index;
            slot.node.setAttribute("d", terrain(index).paths.edge);
            slot.node.setAttribute("transform", `translate(0 ${-index * sectionMetres})`);
          }
          setSectionVisibility(slot, true);
          continue;
        }
        const slot = sections[slotFor(index)];
        setSectionVisibility(slot, true);
        if (slot.index === index) continue;
        slot.index = index;
        slot.node.setAttribute("transform", `translate(0 ${-index * sectionMetres})`);
        const { paths, opacity, bareWildlifeOpacity } = terrain(index);
        localPaint.forEach((part, item) => {
          const path = slot.paths[item];
          const alpha = part === "wildlife" && !vegetation ? bareWildlifeOpacity : opacity[part];
          const enabled = alpha && (part === "wildlife" ? wildlife
            : (part !== "pine" && part !== "grass" && part !== "flowers") || vegetation);
          path.toggleAttribute("hidden", !enabled);
          if (enabled) {
            path.setAttribute("d", paths[part]);
            if (path.getAttribute("opacity") !== alpha) path.setAttribute("opacity", alpha);
          }
        });
      }
      return last - first + 1;
    };
    const warmTerrain = (altitude: number, velocity: number, middleAltitude: number, middleScale: number) => {
      const lead = velocity * .24;
      const next = traversalWindow(altitude + lead, scale);
      const nextMiddle = traversalWindow(middleAltitude + lead * .73, middleScale);
      const direction = velocity < 0 ? -1 : 1;
      const edge = direction === 1 ? "last" : "first";
      const warm = (start: number, finish: number) => {
        for (let index = start + direction; index >= 0 && (finish - index) * direction >= -1; index += direction) {
          if (!terrain.has(index)) { terrain(index); return true; }
        }
        return false;
      };
      // Spread prefetch over callbacks and prioritise the ground with the largest screen movement.
      if (!warm(traversalWindow(altitude, scale)[edge], next[edge]))
        warm(traversalWindow(middleAltitude, middleScale)[edge], nextMiddle[edge]);
    };
    const paintTerrain = (altitude: number, earned: number, velocity: number) => {
      const { low, high, mix, snowy } = traversalBiome(altitude);
      const middleAltitude = altitude * .73;
      foregroundPlane.setAttribute("transform", `translate(${foregroundX.toFixed(2)} ${(traversalFocus + altitude * scale).toFixed(2)}) scale(${scale})`);
      middlePlane.setAttribute("transform", `translate(${middleX.toFixed(2)} ${(traversalFocus + middleAltitude * middleScale).toFixed(2)}) scale(${middleScale})`);
      // Bind the offscreen lead tile before it crosses the clip. Keep the resident window over short climbs.
      const gap = earned - altitude;
      const leadAltitude = altitude + Math.sign(gap) * Math.min(Math.abs(gap), Math.abs(velocity) * .12, sectionMetres * 1.25);
      const ascending = gap === 0 ? velocity >= 0 : gap > 0;
      traversal.terrainSections = setWindow(0, traversalWindow(altitude, scale), traversalWindow(leadAltitude, scale), ascending)
        + setWindow(1, traversalWindow(middleAltitude, middleScale), traversalWindow(leadAltitude * .73, middleScale), ascending);
      warmTerrain(altitude, velocity, middleAltitude, middleScale);
      const campY = traversalFocus + altitude * scale;
      if (campY < 1060) {
        camp.removeAttribute("display");
        camp.setAttribute("transform", `translate(${campX.toFixed(2)} ${campY.toFixed(2)})`);
      } else if (!camp.hasAttribute("display")) camp.setAttribute("display", "none");

      const nextPalette = `--climb-low:${altitudeZones[low].color};--climb-high:${altitudeZones[high].color};--climb-blend:${Math.round(mix * 100)}%;--climb-frost:${Math.round(snowy * 37)}%`;
      if (nextPalette !== palette) {
        palette = nextPalette;
        scene.style.cssText = palette;
      }
    };
    let lastAltitude = NaN;
    let lastPhase = "";
    let lastLedge = NaN;
    return traversal.subscribe(({ altitude, earned, velocity, goat: pose }) => {
      const cameraMoved = altitude !== lastAltitude;
      if (cameraMoved) {
        lastAltitude = altitude;
        paintTerrain(altitude, earned, velocity);
      }
      const detail = Math.round(traversalDetail(velocity) * 20) / 20;
      if (detail !== detailOpacity) {
        if ((detail === 0) !== (detailOpacity === 0))
          foregroundPlane.setAttribute("data-detail", detail === 0 ? "hidden" : "visible");
        detailOpacity = detail;
        foregroundPlane.style.setProperty("--climb-detail", String(detail));
      }
      if (pose.phase !== lastPhase) scene.dataset.goatPhase = pose.phase;
      lastPhase = pose.phase;
      if (!cameraMoved && pose.ledge === lastLedge) return;
      lastLedge = pose.ledge;
      const ledgeY = traversalFocus + (altitude - pose.ledge) * scale;
      const ledgeVisible = pose.ledge > 1 && ledgeY > -25 && ledgeY < 1040;
      footing?.toggleAttribute("hidden", !ledgeVisible);
      if (ledgeVisible) footing?.setAttribute("transform",
        `translate(${(foregroundX + rim(pose.ledge) * scale + 14).toFixed(1)} ${ledgeY.toFixed(1)})`);
    });
  }, [foregroundX, terrain, scale, traversal, vegetation, wildlife, width]);

  return <svg ref={root} className="traversal-scene" x="0" y="0" width="1000" height="1000"
    viewBox={`0 0 ${width} 1000`} preserveAspectRatio="none" pointerEvents="none">
    <defs>
      <linearGradient id={`${id}-rock`} gradientUnits="userSpaceOnUse" x1="-120" x2="255" y1="0" y2="0">
        <stop stopColor="var(--climb-shelf)" /><stop offset=".52" stopColor="var(--climb-face)" />
        <stop offset="1" stopColor="var(--climb-relief)" />
      </linearGradient>
      <linearGradient id={`${id}-facet`} gradientUnits="userSpaceOnUse" x1="10" x2="370" y1="0" y2="0">
        <stop stopColor="var(--climb-relief)" /><stop offset="1" stopColor="var(--climb-face)" />
      </linearGradient>
    </defs>
    <g data-traversal-middle-plane="">
      {slots.map((slot) => <path key={slot} data-traversal-middle="" data-section-hidden="" fill={paint.edge} />)}
    </g>
    <g data-traversal-foreground-plane="">
      {slots.map((slot) => <g data-traversal-section="" key={slot} data-section-hidden="">
        {structurePaint.map((part) => <path key={part}
          fill={part === "wall" ? `url(#${id}-rock)` : part === "buttress" ? `url(#${id}-facet)` : paint[part]}
          stroke={part === "water" ? "var(--climb-snow)" : undefined}
          strokeWidth={part === "water" ? 2.4 : undefined} strokeLinecap="round" />)}
        <g className="traversal-fine-detail">
          {finePaint.map((part) => <path key={part} fill={paint[part]} />)}
        </g>
      </g>)}
    </g>
    <g data-traversal-camp="">
      <path d="M-4000 24Q-182 18-92 6T0 0Q58 4 109-7Q153-17 216-56L4000-70V1300H-4000Z" fill="var(--climb-face)" />
      <path d="M-4000 83Q-185 72-98 44T64 29Q144 28 295-22L4000-27V1300H-4000Z" fill="var(--climb-grass)" />
      <path d="M-95 9Q-39-1 0 0T69 0L60 9Q9 18-58 16Z" fill="var(--climb-shelf)" opacity=".60" />
      <g transform={`translate(${width < 700 ? 80 : 151} 1) scale(${width < 700 ? .90 : 1.18})`} data-traversal-tent="">
        <ellipse cx="6" cy="4" rx="79" ry="9" fill="var(--climb-pine)" opacity=".24" />
        <path d="M-66 2-31-58 40-53 78 2Z" fill="var(--climb-canvas)" />
        <path d="M-66 2-31-58 10 2Z" fill="color-mix(in srgb,var(--climb-canvas),#f4d6a4 36%)" />
        <path d="M-49 2-31-38-5 2Z" fill="#393d39" />
        <path d="M-31-58 40-53 78 2M-31-58 10 2" fill="none" stroke="#f6e3bc" strokeOpacity=".52" strokeWidth="1.7" />
      </g>
      <path d="M-116 9l9-12 19-2 9 9-7 6ZM52 30l10-11 15 4 3 7Z" fill="var(--climb-relief)" />
      {vegetation && <>
        <path d="M-143 8v-15l-24 7 15-22-11 2 15-25-8 1 13-35 15 32-7-1 13 24-9-3 13 26-22-7V8Z" fill="var(--climb-pine)" />
        <path d="M-78 26l-12-16 14 8 8-14-3 19ZM28 15l-13-16 14 9 8-19-3 23ZM-29 49l-5-16 12 11 8-13-3 17Z" fill="var(--climb-pine)" opacity=".8" />
        <path d="M-90 11h5v-4h-5ZM25 3h4v-4h-4ZM-29 34h5v-4h-5Z" fill="#e7c58a" />
      </>}
      {wildlife && <g className={reduced ? undefined : "traversal-butterfly"} transform="translate(-53 -26)" fill="#f1cca3">
        <path d="M0 0Q-10-10-11-4T0 2Q8-9 10-1T0 2Z" />
      </g>}
    </g>
    <g data-traversal-footing="">
      <path d="M-26 3Q-10-3 10 0T49-10Q77-19 114-33L122 11Q64 19 17 16Q-8 13-26 3Z" fill="var(--climb-face)" />
      <path d="M-26 3Q-10-3 10 0T49-10Q77-19 114-33Q64 1 27 6Q-5 9-26 3Z" fill="var(--climb-shelf)" />
    </g>
    {options.goat && <MountainGoat traversal={traversal} animation={goatAnimation} options={goat} rim={terrain.rim}
      originX={foregroundX} worldScale={scale} reduced={reduced} />}
  </svg>;
});
