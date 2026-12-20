import { memo, useId, useMemo, type ReactNode } from "react";
import { cameraTransform, project, type WorldCamera } from "./mountain-camera";
import { drawPoint, elevationZones, type LocalObject, type MountainArchetype, type MountainGeometry } from "./main-mountain";
import { clamp, cssColor, mix, tint, type LightingState, type RGB } from "./lighting";

export type MountainGuides = { zones: boolean; route: boolean; bounds: boolean; safe: boolean };
export const defaultMountainGuides: MountainGuides = { zones: false, route: false, bounds: false, safe: false };

const materials: Record<MountainArchetype, { rock: RGB; foot: RGB }> = {
  alpine: { rock: [119, 133, 144], foot: [94, 124, 111] },
  emerald: { rock: [112, 132, 114], foot: [111, 144, 116] },
  twin: { rock: [130, 128, 145], foot: [105, 126, 119] },
};

const facing = [-.91, -.40, .41, .92];

export function bindMountainLight(svg: SVGSVGElement, archetype: MountainArchetype) {
  const targets = new Map<string, SVGElement[]>();
  for (const node of svg.querySelectorAll<SVGElement>("[data-mountain-paint]")) {
    const key = node.dataset.mountainPaint!;
    const nodes = targets.get(key) ?? [];
    nodes.push(node);
    targets.set(key, nodes);
  }
  const { rock, foot } = materials[archetype];
  const paintKeys = [...targets.keys()];
  const previous: Record<string, string> = {};
  let previousColors: Record<string, RGB> | undefined;
  return (light: LightingState, immediate: boolean) => {
    if (!targets.size) return;
    const climate = light.terrainWeather;
    const day = clamp((light.ambient + light.sun.glow * .16) * 1.28);
    const sun = light.sun.glow * .80;
    const moon = light.moon.glow * .48;
    const ambient = tint([39, 48, 68], [184, 183, 170], day);
    const lit = (material: RGB, normal: number, shadow: number, elevation: number): RGB => {
      const impact = (x: number) => .54 + normal * (x * 2 - 1) * .64;
      let value = tint(tint(ambient, material, .38 + day * .28),
        tint(light.sky[1], light.mist, .36), .095 + elevation * .07 + light.haze * .115);
      value = tint(value, tint([28, 42, 56], climate?.shadow ?? [55, 65, 79], .65), shadow);
      value = tint(value, light.sunColor, sun * impact(light.sun.x) * .47);
      value = tint(value, light.moonColor, moon * impact(light.moon.x) * .39);
      if (climate) value = tint(value, climate.veil, climate.cool * .11 + climate.fog * .16);
      return value;
    };
    const colors: Record<string, RGB> = {
      foot: lit(foot, -.33, .28, .05),
      basin: lit(foot, .29, .49, 0),
      ledge: lit(tint(rock, foot, .36), -.65, .23, .3),
      life: lit([50, 81, 71], 0, .60, .1),
      stone: lit(rock, .45, .46, .18),
      canvas: lit([206, 158, 106], -.66, .13, .1),
      snowTop: tint(lit([215, 223, 225], -.25, .06, 1), [242, 235, 219], mix(.04, .57, day)),
      snowBase: tint(lit([184, 207, 221], .45, .21, .68), [206, 214, 221], mix(.05, .40, day)),
    };
    for (let face = 0; face < facing.length; face++) {
      const shade = [.08, .19, .38, .13][face];
      colors[`top-${face}`] = lit(rock, facing[face], shade, .92);
      colors[`toe-${face}`] = lit(tint(rock, foot, .61), facing[face], shade + .15, .03);
    }
    if (targets.has("alpine-rock")) {
      const air = tint(light.sky[1], light.mist, .54);
      colors["alpine-rock"] = tint(lit([120, 138, 146], -.49, .18, .92), air, .10 + light.haze * .18);
      colors["alpine-wall"] = lit([105, 127, 130], .52, .38, .76);
      colors["alpine-shadow"] = lit([79, 105, 113], .78, .49, .50);
      colors["alpine-shoulder"] = tint(lit([103, 130, 133], .15, .34, .66), air, .14 + light.haze * .23);
      colors["alpine-foot"] = lit([78, 113, 105], -.20, .41, .19);
      colors["alpine-meadow"] = lit([132, 147, 112], -.62, .23, .15);
      colors["alpine-ledge"] = lit([144, 153, 144], -.37, .29, .60);
      colors["alpine-snow"] = tint(colors.snowTop, air, .10 + light.haze * .17);
      colors["alpine-ice"] = tint(colors.snowBase, colors["alpine-wall"], .23 + light.haze * .19);
      colors.life = lit([49, 88, 72], 0, .63, .1);
    }
    // Avoid repainting the large faces for small colour changes during overlapping heavy precipitation.
    const lastPaint = previousColors;
    if (!immediate && lastPaint && paintKeys.every((key) => {
      const last = lastPaint[key];
      const next = colors[key];
      return Math.abs(last[0] - next[0]) < 2.5 && Math.abs(last[1] - next[1]) < 2.5 && Math.abs(last[2] - next[2]) < 2.5;
    })) return;
    previousColors = colors;
    for (const [key, nodes] of targets) {
      const value = cssColor(colors[key]);
      if (previous[key] === value) continue;
      for (const node of nodes) node.setAttribute(node.tagName === "stop" ? "stop-color" : "fill", value);
      previous[key] = value;
    }
  };
}

const pine = "M0 0L-.025 -.23-.25 -.20-.17 -.38-.30 -.35-.15 -.58-.23 -.54 0 -1 .19 -.63 .105 -.66 .27 -.44 .16 -.47 .31 -.24 .08 -.29 .045 0Z";
const grass = "M-.22 0Q-.30 -.33-.62 -.54Q-.25 -.46-.12 -.16Q-.14 -.48.01 -.78Q.11 -.48.06 -.12Q.24 -.44.51 -.52Q.26 -.25.21 0Z";
const boulder = "M-.50 .02L-.38 -.29-.10 -.47.26 -.38.53 -.08.33 .04Z";

function MountainObject({ object }: { object: LocalObject }) {
  const { kind, point, size, flip, band } = object;
  return <g transform={`translate(${drawPoint(point)}) scale(${size * flip} ${size})`}
    data-base-shelter={kind === "shelter" ? "" : undefined}>
    {kind === "shelter" ? <>
      <path d="M-.75 .04L.80 .04 1.04 .20-.83 .20Z" opacity=".17" fill="#24343F" />
      <path d="M-.65 0L-.21 -.71.52 -.64.91 0Z" fill="#AE8566" data-mountain-paint="canvas" />
      <path d="M-.65 0L-.21 -.71.23 0Z" fill="#D8AA79" opacity=".94" />
      <path d="M-.43 0L-.21 -.43.015 0Z" fill="#3C4645" />
      <path d="M-.21 -.71L.52 -.64.91 0" fill="none" stroke="#F4F0E6" strokeOpacity=".45" strokeWidth=".024" />
    </> : kind === "rock" ? <path d={boulder} /> :
      <path d={kind === "pine" ? pine : grass}
        style={{ transform: `skewX(var(--weather-sway-${band}, 0deg))` }} />}
  </g>;
}

function AlpineSurfaces({ alpine, height, snowVisible, id, ground }: {
  alpine: NonNullable<MountainGeometry["alpine"]>; height: number; snowVisible: boolean; id: string; ground: string;
}) {
  const gradient = (key: string) => `url(#${id}-${key})`;
  return <>
    <defs>
      <clipPath id={`${id}-shape`}><path d={alpine.outline} /></clipPath>
      <linearGradient id={`${id}-stone`} gradientUnits="userSpaceOnUse" x2="0" y1={-height} y2={height * .24}>
        <stop stopColor="#A1AFB0" data-mountain-paint="alpine-rock" />
        <stop offset=".57" stopColor="#7C9390" data-mountain-paint="alpine-shoulder" />
        <stop offset=".82" stopColor="#52766A" data-mountain-paint="alpine-foot" />
        <stop offset="1" stopColor="#3e5656" data-paint-stop-color="--mountain-ground-floor" />
      </linearGradient>
      <linearGradient id={`${id}-shoulder`} gradientUnits="userSpaceOnUse" x2="0" y1={-height * .77} y2={-height * .09}>
        <stop stopColor="#7C9390" data-mountain-paint="alpine-shoulder" />
        <stop offset=".58" stopColor="#7C9390" data-mountain-paint="alpine-shoulder" />
        <stop offset="1" stopColor="#7C9390" stopOpacity="0" data-mountain-paint="alpine-shoulder" />
      </linearGradient>
      <linearGradient id={`${id}-wall`} gradientUnits="userSpaceOnUse" x1="50" x2="300" y1={-height} y2={-height * .15}>
        <stop stopColor="#85989B" data-mountain-paint="alpine-wall" />
        <stop offset=".58" stopColor="#577479" data-mountain-paint="alpine-shadow" />
        <stop offset="1" stopColor="#52766A" stopOpacity="0" data-mountain-paint="alpine-foot" />
      </linearGradient>
      {snowVisible && <linearGradient id={`${id}-snow`} gradientUnits="userSpaceOnUse" x2="100"
        y1={-height * .99} y2={-height * .64}>
        <stop stopColor="#E1E5DE" data-mountain-paint="alpine-snow" />
        <stop offset="1" stopColor="#9CAFB5" data-mountain-paint="alpine-ice" />
      </linearGradient>}
    </defs>
    <path d={ground} fill={gradient("stone")} data-ground-outline="" />
    <g clipPath={gradient("shape")}>
      <path d={alpine.westFace} fill={gradient("wall")} opacity={alpine.relief * .53} />
      <path d={alpine.eastFace} fill={gradient("wall")} opacity={alpine.relief} />
      <path d={alpine.shoulder} fill={gradient("shoulder")} opacity={alpine.relief * .69} />
      {snowVisible && <g data-ascent-snow="">
        <path d={alpine.snow + alpine.drift} fill={gradient("snow")} opacity={alpine.snowOpacity} />
        <path d={alpine.snowRib} fill="#85989B" data-mountain-paint="alpine-wall" opacity={.40 + alpine.relief * .22} />
      </g>}
      {alpine.details && <path d={alpine.details} fill="#577479" data-mountain-paint="alpine-shadow" opacity={alpine.relief * .30} />}
      <path d={alpine.ledge} fill="#91A097" data-mountain-paint="alpine-ledge" opacity={.36 + alpine.relief * .30} />
    </g>
  </>;
}

function LowerTerrain({ world, id }: { world: MountainGeometry; id: string }) {
  const { ground, height, anchors: { base } } = world;
  const key = world.alpine ? "alpine-meadow" : "ledge";
  return <g data-ground-cover="">
    <defs>
      <radialGradient id={`${id}-meadow`} gradientUnits="userSpaceOnUse"
        cx={base.x - height * .095} cy={-base.elevation + height * .05} r={height * .38}>
        <stop stopColor="#82967a" data-mountain-paint={key} stopOpacity=".74" />
        <stop offset=".46" stopColor="#82967a" data-mountain-paint={key} stopOpacity=".45" />
        <stop offset="1" stopColor="#82967a" data-mountain-paint={key} stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${id}-valley-bed`} gradientUnits="userSpaceOnUse" x2="0"
        y1={-height * .03} y2={height * .37}>
        <stop stopColor="#607973" data-paint-stop-color="--mountain-ground-slope" />
        <stop offset="1" stopColor="#3e5656" data-paint-stop-color="--mountain-ground-floor" />
      </linearGradient>
    </defs>
    <path d={ground.meadow} fill={`url(#${id}-meadow)`} />
    <path d={ground.foreground} fill={`url(#${id}-valley-bed)`} data-ground-foreground="" />
    <path d={ground.valleyFold} fill="#233d3f" data-paint-fill="--mountain-ground-shade" opacity=".29" />
  </g>;
}

const MountainArtwork = memo(function MountainArtwork({ world, objects, vegetation, snowVisible, id }: {
  world: MountainGeometry; objects: LocalObject[]; vegetation: boolean; snowVisible: boolean; id: string;
}) {
  const clip = `url(#${id}-shape)`;
  const gradient = (name: string) => `url(#${id}-${name})`;
  return <>
    <path d={world.outline} fill="none" data-mountain-outline="" />
    {world.alpine ? <AlpineSurfaces alpine={world.alpine} height={world.height} ground={world.ground.outline}
      snowVisible={snowVisible} id={id} /> : <>
    <defs>
      {snowVisible && <clipPath id={`${id}-shape`}><path d={world.outline} /></clipPath>}
      {world.faces.map((_, i) => <linearGradient key={i} id={`${id}-face-${i}`} gradientUnits="userSpaceOnUse"
        x1="0" x2="0" y1={-world.height * .91} y2={-world.height * .008}>
        <stop stopColor={["#A6AEA9", "#869797", "#70848D", "#93A39F"][i]} data-mountain-paint={`top-${i}`} />
        <stop offset=".78" stopColor={["#617C72", "#506A64", "#405A58", "#58756B"][i]} data-mountain-paint={`toe-${i}`} />
        <stop offset="1" stopColor="#506A64" stopOpacity="0" data-mountain-paint={`toe-${i}`} />
      </linearGradient>)}
      <linearGradient id={`${id}-slope`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={-world.height * .23} y2={world.height * .10}>
        <stop stopColor="#648070" data-mountain-paint="foot" />
        <stop offset="1" stopColor="#3e5656" data-paint-stop-color="--mountain-ground-floor" />
      </linearGradient>
      {snowVisible && <linearGradient id={`${id}-snow`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={-world.height} y2={-world.height * .55}>
        <stop stopColor="#F4F0E6" data-mountain-paint="snowTop" />
        <stop offset="1" stopColor="#BBCAD0" data-mountain-paint="snowBase" />
      </linearGradient>}
    </defs>
    <path d={world.ground.outline} fill={gradient("slope")} data-ground-outline="" />
    {world.faces.map((d, i) => <path key={i} d={d} fill={gradient(`face-${i}`)} stroke={gradient(`face-${i}`)} strokeWidth=".55" />)}
    {world.pale && <path d={world.pale} fill="#E8E9DF" opacity=".055" />}
    {world.dark && <path d={world.dark} fill="#24343F" opacity=".09" />}
    {snowVisible && <g clipPath={clip} data-ascent-snow="">
        <path d={world.snow} fill={gradient("snow")} opacity={Math.min(1, .84 + world.coverage * .2)} />
        <path d={world.drift} fill={gradient("snow")} opacity=".79" />
        {[1, 2].map((face) => <g key={face}>
          <clipPath id={`${id}-snow-face-${face}`}><path d={world.faces[face]} /></clipPath>
          <path d={world.snow} clipPath={`url(#${id}-snow-face-${face})`} fill="#596D87" opacity={face === 2 ? .23 : .12} />
        </g>)}
        <path d={world.exposed} fill={gradient("face-1")} opacity=".81" />
    </g>}
    <path d={world.ledges} fill="#849488" data-mountain-paint="ledge" opacity=".46" />
    </>}
    {world.strata.length > 0 && <g data-climb-detail="" opacity=".24">
      <clipPath id={`${id}-strata`}><path d={world.outline} /></clipPath>
      <g clipPath={gradient("strata")} fill="#64757A" data-mountain-paint="stone">
        {world.strata.map((band, index) => <path key={index} d={band.path} data-climb-band={index} />)}
      </g>
    </g>}
    <LowerTerrain world={world} id={id} />
    <path d={world.trail} fill="none" stroke="#C5BEA6" strokeWidth={world.alpine ? .85 : 1.25}
      strokeOpacity={world.alpine ? .28 : .34} strokeLinecap={world.alpine ? "round" : undefined} strokeLinejoin="round" />
    <g fill="#64757A" data-mountain-paint="stone">
      {objects.filter((object) => object.kind === "rock").map((object, i) => <MountainObject key={i} object={object} />)}
    </g>
    {vegetation && <g data-tree-stand="" fill="#34574D" data-mountain-paint="life">
      {objects.filter((object) => object.kind === "pine" || object.kind === "grass")
        .map((object, i) => <MountainObject key={i} object={object} />)}
    </g>}
    {world.objects.filter((object) => object.kind === "shelter").map((object, i) => <MountainObject key={i} object={object} />)}
  </>;
});

function SummitLandmarks({ world, flag, route }: { world: MountainGeometry; flag: boolean; route: boolean }) {
  const unit = world.height / 940;
  const routePath = useMemo(() => `M${world.route.map(drawPoint).join("L")}`, [world]);
  return <g data-reveal-landmarks="" display="none">
    {route && <g data-reveal-route="" opacity="0" fill="none" stroke="#eee3cd">
      <path d={routePath} strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {elevationZones.map(({ id }) => <circle key={id} cx={world.anchors[id].x} cy={-world.anchors[id].elevation}
        r={2.7 * unit} fill="#eee3cd" stroke="#5b5a56" strokeWidth=".65" vectorEffect="non-scaling-stroke" />)}
    </g>}
    <g transform={`translate(${drawPoint(world.anchors.summit)}) scale(${Math.min(unit, 2)})`}>
      <path data-reveal-highlight="" opacity="0" d="M-13 10Q-6 3 0 0L9 6Q3 5 0 3Z" fill="#f1dfba" />
      {flag && <g data-reveal-flag="" fill="none" opacity="0">
        <path d="M0 1V-23" stroke="#514a45" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M1.3 0V-23" stroke="#ebdccc" strokeWidth=".7" />
        <g transform="translate(0 -23)">
          <path data-reveal-pennant="" d="M1 0Q8 -1 13 2Q17 4 22 3L17 7Q8 8 1 9Z"
            fill="#d59a85" stroke="#eee0cb" strokeOpacity=".5" strokeWidth=".48" />
        </g>
      </g>}
    </g>
  </g>;
}

export function MainMountain({ world, camera, vegetation, snowVisible, ascent, flag, route, children }: {
  world: MountainGeometry; camera: WorldCamera; vegetation: boolean; snowVisible: boolean; ascent: boolean;
  flag: boolean; route: boolean; children?: ReactNode;
}) {
  const id = useId();
  const objects = useMemo(() => ascent ? world.objects : world.objects.filter((object) => {
    const { x, y } = project(camera, object.point);
    const top = y - object.size * camera.scale * 1000 / camera.height;
    return x > -145 && x < 1145 && y > -85 && top < 1085;
  }), [world, camera, ascent]);
  const artwork = (
    <g transform={cameraTransform(camera)} data-mountain-camera="">
      <MountainArtwork world={world} id={id} vegetation={vegetation} objects={objects} snowVisible={snowVisible} />
      <SummitLandmarks world={world} flag={flag} route={route} />
      {children}
    </g>
  );
  const isolated = camera.width >= 800 && camera.width / camera.height > 1.15;
  return <g data-main-mountain="" className="camera-layer main-mountain" pointerEvents="none">
    {isolated ? <foreignObject width="1000" height="1000" pointerEvents="none">
      <div className="main-mountain-paint-layer">
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true">
          {artwork}
        </svg>
      </div>
    </foreignObject> : artwork}
  </g>;
}

export function MountainOverlays({ world, camera, guides }: {
  world: MountainGeometry; camera: WorldCamera; guides: MountainGuides;
}) {
  const { left, right, top, bottom } = world.bounds;
  const labelTransform = (x: number, y: number) =>
    `translate(${x} ${y}) scale(${1000 / camera.width} ${1000 / camera.height})`;
  return <>
    {(guides.zones || guides.route || guides.bounds) && <g pointerEvents="none" className="camera-layer mountain-overlay">
      <g transform={cameraTransform(camera)} data-mountain-guides="">
        {guides.zones && elevationZones.map(({ id, high, low }) => (
          <rect key={id} x={left} y={-high * world.height} width={right - left} height={(high - low) * world.height} fill="#F4F0E6" fillOpacity=".08"
            stroke="#F4F0E6" strokeWidth="1" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
        ))}
        {guides.bounds && <rect x={left} y={-top} width={right - left} height={top - bottom} fill="none"
          stroke="#F4F0E6" strokeWidth="1.5" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />}
        {guides.route && <path d={`M${world.route.map(drawPoint).join("L")}`} stroke="#F4F0E6" fill="none" strokeWidth="1.6"
          strokeDasharray="4 4" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
      </g>
      {guides.zones && elevationZones.map(({ id, name, high }) => {
        const point = project(camera, { x: left, elevation: high * world.height });
        return <text key={id} data-zone-label={id} transform={labelTransform(Math.max(24, point.x), point.y)} x="7" y="15">{name}</text>;
      })}
      {guides.route && elevationZones.map(({ id, name }) => {
        const point = project(camera, world.anchors[id]);
        return <g key={id} transform={labelTransform(point.x, point.y)} data-route-anchor={id}>
          <circle r="4" fill="#D59A85" stroke="#F4F0E6" strokeWidth="1" />
          <text x="8" y="-7">{name}</text>
        </g>;
      })}
    </g>}
    {guides.safe && <rect data-gameplay-safe-area="" x={camera.width / camera.height < .85 ? 65 : 90}
      width={camera.width / camera.height < .85 ? 870 : 610} y="95" height="765" fill="none" stroke="#F4F0E6"
      pointerEvents="none" strokeWidth="1.5" strokeDasharray="7 6" vectorEffect="non-scaling-stroke" />}
  </>;
}
