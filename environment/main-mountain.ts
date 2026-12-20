import { seededRandom } from "./terrain";

import { refineAlpine } from "./alpine-artwork";
import { connectMountainGround } from "./mountain-ground";

export const mountainArchetypes = {
  alpine: "Alpine Peak",
  emerald: "Emerald Giant",
  twin: "Twin Peaks",
} as const;
export type MountainArchetype = keyof typeof mountainArchetypes;
export const alpineTreatments = {
  soft: "Soft Atmospheric",
  sculpted: "Sculpted Alpine",
  monumental: "Monumental Minimalism",
  original: "Task 003D reference",
} as const;
export type AlpineTreatment = keyof typeof alpineTreatments;
export const defaultAlpineTreatment: AlpineTreatment = "monumental";
export const defaultWorldScale = 10;

export type MountainSpec = {
  archetype: MountainArchetype;
  treatment?: AlpineTreatment;
  seed: string;
  height: number;
  width: number;
  ruggedness: number;
  complexity: number;
  vegetation: number;
  snow: number;
  snowline: number;
  worldScale?: number;
};

export type Point = { x: number; elevation: number };
type Fraction = readonly [number, number];
type Profile = {
  width: number;
  height: number;
  // Left rim, buttress ribs and right rim share each stratum.
  strata: readonly (readonly [number, number, number, number, number, number])[];
  shoulder: readonly Fraction[];
  snowBias: number;
};

const profiles: Record<MountainArchetype, Profile> = {
  alpine: {
    width: 1160, height: 940, snowBias: 0,
    strata: [
      [0, -.60, -.28, -.03, .35, .62],
      [.11, -.50, -.33, .10, .27, .56],
      [.23, -.42, -.23, .01, .22, .49],
      [.34, -.36, -.20, .08, .30, .40],
      [.45, -.31, -.15, .02, .24, .35],
      [.56, -.23, -.09, .13, .19, .30],
      [.66, -.16, -.08, .03, .22, .27],
      [.76, -.17, -.035, .11, .17, .20],
      [.86, -.09, -.015, .065, .13, .155],
      [.93, -.042, .018, .05, .085, .11],
      [1, .058, .058, .058, .058, .058],
    ],
    shoulder: [[.139, .892], [.174, .845], [.205, .794], [.232, .79]],
  },
  emerald: {
    width: 1380, height: 790, snowBias: .16,
    strata: [
      [0, -.66, -.37, -.08, .31, .68],
      [.11, -.61, -.42, -.19, .23, .57],
      [.23, -.51, -.37, -.11, .27, .56],
      [.34, -.42, -.29, -.16, .18, .49],
      [.45, -.38, -.23, -.08, .21, .40],
      [.56, -.29, -.17, -.13, .12, .33],
      [.66, -.24, -.19, -.035, .11, .29],
      [.76, -.19, -.14, -.063, .09, .23],
      [.86, -.14, -.105, -.02, .045, .14],
      [.93, -.115, -.085, -.043, -.018, .063],
      [1, -.065, -.065, -.065, -.065, -.065],
    ],
    shoulder: [[.108, .905], [.153, .865], [.197, .826], [.222, .814]],
  },
  twin: {
    width: 1260, height: 870, snowBias: .038,
    strata: [
      [0, -.64, -.32, -.11, .29, .64],
      [.11, -.57, -.37, -.035, .23, .56],
      [.23, -.49, -.29, -.07, .26, .50],
      [.34, -.40, -.24, -.12, .22, .43],
      [.45, -.37, -.15, -.075, .24, .42],
      [.56, -.28, -.18, -.055, .13, .38],
      [.66, -.26, -.19, -.035, .15, .34],
      [.76, -.21, -.135, -.078, .02, .28],
      [.86, -.16, -.125, -.05, -.019, .045],
      [.93, -.137, -.098, -.07, -.044, .001],
      [1, -.091, -.091, -.091, -.091, -.091],
    ],
    shoulder: [[.079, .797], [.116, .779], [.146, .807], [.213, .908], [.236, .915], [.252, .877], [.285, .819]],
  },
};

export const defaultMountain: MountainSpec = {
  archetype: "alpine", treatment: defaultAlpineTreatment, seed: "ridge-4192", height: 100, width: 100, ruggedness: 55,
  complexity: 55, vegetation: 58, snow: 65, snowline: 73,
};

export const elevationZones = [
  { id: "base", name: "Base Camp", low: 0, high: .34 },
  { id: "ridge", name: "Ridge", low: .34, high: .73 },
  { id: "summit", name: "Summit", low: .73, high: 1 },
] as const;

export type LocalObject = { kind: "pine" | "grass" | "rock" | "shelter"; point: Point; size: number; flip: number; band: number };

export type MountainGeometry = ReturnType<typeof generateMountain>;

export function drawPoint(p: Point) {
  return `${p.x.toFixed(2)} ${(-p.elevation).toFixed(2)}`;
}

function path(points: readonly Point[], close = true) {
  return `M${points.map(drawPoint).join("L")}${close ? "Z" : ""}`;
}

const blend = (a: Point, b: Point, weight: number): Point => ({
  x: a.x + (b.x - a.x) * weight,
  elevation: a.elevation + (b.elevation - a.elevation) * weight,
});

function footprintContains(outline: readonly Point[], p: Point) {
  let inside = false;
  for (let index = 0, prior = outline.length - 1; index < outline.length; prior = index++) {
    const a = outline[index];
    const b = outline[prior];
    if ((a.elevation > p.elevation) === (b.elevation > p.elevation)) continue;
    const edge = a.x + (b.x - a.x) * (p.elevation - a.elevation) / (b.elevation - a.elevation);
    if (edge > p.x) inside = !inside;
  }
  return inside;
}

function insetFromRim(footprint: readonly Point[], p: Point) {
  const crossings: number[] = [];
  for (const [i, a] of footprint.entries()) {
    const b = footprint[(i + 1) % footprint.length];
    if ((a.elevation > p.elevation) === (b.elevation > p.elevation)) continue;
    crossings.push(a.x + (b.x - a.x) * (p.elevation - a.elevation) / (b.elevation - a.elevation));
  }
  if (!crossings.length) return p;
  return { x: Math.max(Math.min(...crossings) + 6, Math.min(Math.max(...crossings) - 6, p.x)), elevation: p.elevation };
}

export function generateMountain(spec: MountainSpec) {
  const profile = profiles[spec.archetype];
  const worldScale = Math.max(1, Math.min(15, spec.worldScale ?? defaultWorldScale));
  const width = profile.width * spec.width / 100 * worldScale;
  const height = profile.height * spec.height / 100 * worldScale;
  const random = seededRandom(`main/mountain/v1/${spec.archetype}/${spec.seed.trim() || defaultMountain.seed}`);
  const jitter = () => random() - .5;
  const rugged = spec.ruggedness / 100;
  const shift = jitter() * .065;
  const peak = profile.strata.at(-1)![1] + shift;
  const point = (x: number, t: number): Point => ({ x: x * width, elevation: t * height });
  const rows = profile.strata.map(([t, ...xs], index) => {
    if (t === 1) return xs.map(() => point(peak, 1));
    const spray = (index > 6 ? .021 : .035) * (.25 + rugged * 1.35);
    const elevation = index === 0 ? 0 : t + jitter() * .027 * rugged;
    return xs.map((x, j) => {
      const cut = j === 0 || j === 4 ? rugged * .53 : rugged * .22;
      return point(x + (x - peak) * (cut - .26) * (index % 2 ? .31 : -.16) + jitter() * spray + t * shift, elevation);
    });
  });
  const col = (index: number) => rows.map(row => row[index]);
  const left = col(0);
  const right = col(4);
  const shoulder = profile.shoulder.map(([x, t]) => point(x + t * shift + jitter() * .012, t + jitter() * .008));
  // The right crest weaves through the saddle and shoulder before it descends.
  const crest = [...left, right[9], ...shoulder, right[7], ...right.slice(0, 7).reverse()];
  const heel = [point(.53, -.042), point(.31, -.108), point(.08, -.161), point(-.23, -.14), point(-.53, -.078)];
  const footprint = [...crest, ...heel];
  const outline = path(footprint);
  const summit = left.at(-1)!;
  const bounds = {
    left: Math.min(...crest.map(p => p.x)), right: Math.max(...crest.map(p => p.x)),
    bottom: -.161 * height, top: height,
  };
  const inFace = (row: number, face: number, part: number) => blend(rows[row][face], rows[row][face + 1], part);

  const surfaces = [
    [...left, ...col(1).reverse(), ...heel.slice(3)],
    [...col(1), ...col(2).reverse(), ...heel.slice(2, 4)],
    [...col(2), ...col(3).reverse(), ...heel.slice(0, 3)],
    [...col(3), ...crest.slice(left.length), heel[0]],
  ];
  // Narrow strata follow the fall line of the buttresses. Reuse two paint channels for the accents.
  const pale: string[] = [];
  const dark: string[] = [];
  for (const [index, [face, bottom, top, offset]] of [
    [0, 0, 4, .55], [1, 0, 5, .60], [2, 0, 3, .35], [3, 1, 7, .24],
    [0, 3, 6, .21], [1, 4, 9, .50], [2, 5, 9, .64], [3, 4, 8, .34],
    [1, 2, 5, .18], [2, 2, 6, .38], [0, 6, 9, .50], [3, 2, 5, .71],
  ].entries()) {
    const spread = jitter() * .145 + .17;
    const rim = [];
    for (let level = bottom + 1; level < top; level++) {
      rim.push(inFace(level, face, Math.min(.97, offset + spread + jitter() * .28)));
    }
    if (index >= Math.round(spec.complexity / 100 * 12)) continue;
    (index % 3 === 0 ? dark : pale).push(path([
      inFace(bottom, face, offset), ...rim, inFace(top, face, offset),
      inFace(top - 1, face, offset * .42), inFace(bottom + 1, face, offset * .60),
    ]));
  }

  // Broad toe and shelves underlie the local objects and the climbing route.
  const base = inFace(1, 0, .78);
  const ridge = inFace(5, 3, .61);
  const firstRise = inFace(2, 1, .61);
  const campTrail = { x: blend(base, firstRise, .63).x, elevation: base.elevation };
  const route = [
    base, campTrail, firstRise, inFace(2, 2, .30), inFace(3, 2, .76),
    inFace(4, 3, .45), ridge, inFace(5, 2, .43), inFace(6, 1, .63),
    inFace(7, 2, .12), inFace(8, 1, .70), inFace(9, 2, .22), summit,
  ];
  const ledges = [base, route[3], ridge, route[8]].map((p, i) => {
    const span = i === 0 ? 114 : i === 2 ? 63 : 29;
    return path([
      { x: p.x - span, elevation: p.elevation - span * .073 },
      { x: p.x - span * .32, elevation: p.elevation + span * .065 },
      { x: p.x + span * .47, elevation: p.elevation + span * .027 },
      { x: p.x + span * 1.19, elevation: p.elevation - span * .086 },
      { x: p.x + span * .33, elevation: p.elevation - span * .21 },
      { x: p.x - span * .23, elevation: p.elevation - span * .20 },
      { x: p.x - span * .55, elevation: p.elevation - span * .30 },
    ].map((p) => insetFromRim(footprint, p)));
  }).join(" ");
  const coverage = spec.snow / 100;
  const line = Math.min(.97, spec.snowline / 100 + profile.snowBias + (.60 - coverage) * .23);
  const snowEdge = [-.73, -.39, -.29, -.235, -.177, -.13, -.085, -.038, .005, .04, .09, .132, .178, .245, .34, .53, .75]
    .map((x, index) => point(x, line + (index % 4 * .019 - .041 + jitter() * .096) * (.35 + coverage)));
  const snow = coverage > 0 ? path([point(-.8, 1.02), point(.8, 1.02), ...snowEdge.reverse()]) : "";
  const drift = coverage > .39 && profile.snowBias < .10 ? path([
    inFace(7, 1, .67), inFace(7, 2, .15), inFace(6, 2, .03),
    inFace(6, 1, .73), blend(inFace(6, 1, .65), inFace(5, 1, .65), .29),
  ]) : "";
  const exposed = path([
    inFace(7, 0, .23), inFace(8, 0, .62), inFace(9, 0, .36), inFace(9, 0, .78),
    inFace(8, 0, .85), inFace(8, 1, .29), inFace(7, 1, .31), inFace(7, 0, .72),
  ]) + path([
    inFace(7, 2, .60), inFace(8, 2, .63), inFace(9, 2, .26),
    inFace(8, 2, .84), inFace(7, 3, .13), inFace(7, 3, .41),
  ]);
  const snowFloor = snow ? Math.min(...snowEdge.map((p) => p.elevation), (drift ? .56 : .74) * height) : Infinity;

  const propsRandom = seededRandom(`main/objects/v1/${spec.archetype}/${spec.seed.trim() || defaultMountain.seed}`);
  const objects: LocalObject[] = [{ kind: "shelter", point: { x: base.x - 13, elevation: base.elevation + 1 }, size: 22, flip: 1, band: 0 }];
  for (const [offset, rise, size, band] of [[-63, -10, 33, 0], [-46, -17, 23, 1], [41, 2, 28, 2], [57, -12, 21, 1], [82, -19, 40, 0], [-93, -30, 32, 2]]) {
    if (band / 5 >= spec.vegetation / 100) continue;
    objects.push({ kind: "pine", point: { x: base.x + offset, elevation: base.elevation + rise }, size, flip: offset < 0 ? -1 : 1, band });
  }
  for (const [anchor, offset, rise, size] of [[base, -28, -9, 9], [base, 24, -21, 11], [ridge, -18, -10, 9], [ridge, 16, -14, 7]] as const) {
    objects.push({ kind: "rock", point: { x: anchor.x + offset, elevation: anchor.elevation + rise }, size, flip: 1, band: 0 });
  }
  for (let i = 0; i < 35; i++) {
    const choice = propsRandom();
    const fraction = propsRandom();
    const retained = propsRandom();
    const size = propsRandom();
    const side = propsRandom();
    const isAlpine = i >= 25;
    const row = isAlpine ? 3 + i % 4 : 1 + i % 2;
    const face = i % 7 > 3 ? 0 : i % 3;
    const p = inFace(row, face, .14 + fraction * .72);
    p.elevation -= 3 + side * (row < 3 ? 29 : 13);
    const kind = choice < (isAlpine ? .09 : .55) ? "pine" : choice < .74 ? "grass" : "rock";
    if (Math.abs(p.x - base.x) < 25 && Math.abs(p.elevation - base.elevation) < 16) continue;
    if (kind !== "rock" && retained > spec.vegetation / 100 * (isAlpine ? .59 : 1)) continue;
    objects.push({ kind, point: p, size: kind === "pine" ? 12 + size * 21 : 6 + size * 9, flip: i % 2 ? -1 : 1, band: i % 3 });
  }
  objects.sort((a, b) => b.point.elevation - a.point.elevation);
  const original = {
    outline, footprint, bounds, summit, height, faces: surfaces.map((surface) => path(surface)), ledges, snow, snowFloor, drift, exposed,
    pale: pale.join(" "), dark: dark.join(" "), objects: objects.filter((object) => footprintContains(footprint, object.point)), coverage,
    route, anchors: { base, ridge, summit },
    trail: `M${drawPoint({ x: base.x - 102, elevation: base.elevation - 12 })}Q${drawPoint({ x: base.x - 29, elevation: base.elevation - 6 })} ${drawPoint(base)}T${drawPoint({ x: base.x + 94, elevation: base.elevation - 1 })}M${drawPoint(route[7])}Q${drawPoint({ x: ridge.x - 52, elevation: ridge.elevation + 4 })} ${drawPoint(ridge)}`,
    scenic: { ridgeLookout: inFace(6, 3, .57), summitApproach: route.at(-2)! },
  };
  const treatment = spec.treatment ?? defaultAlpineTreatment;
  const alpine = spec.archetype === "alpine" && treatment !== "original"
    ? refineAlpine(treatment, spec, width, height, original.anchors, line) : undefined;
  const ground = connectMountainGround(alpine?.rim ?? crest, base, width, height, spec.seed.trim() || defaultMountain.seed);
  const localFootprint = alpine?.footprint ?? footprint;
  const localObjects = alpine?.objects ?? objects;
  const shelter = localObjects.find((object) => object.kind === "shelter")!;
  const detailRandom = seededRandom(`main/climb/v1/${spec.archetype}/${spec.seed}`);
  if (worldScale > 1) {
    // Keep campsite props in local units as the geological layout gets larger.
    for (const [offset, drop, kind, size] of [
      [-27, 4, "pine", 25], [34, 7, "pine", 29], [-16, 8, "rock", 6],
      [21, 5, "rock", 8], [-10, 8, "grass", 6], [14, 6, "grass", 5], [27, 9, "grass", 7],
    ] as const) {
      if (kind !== "rock" && spec.vegetation === 0) continue;
      localObjects.push({ kind, point: { x: shelter.point.x + offset, elevation: shelter.point.elevation - drop },
        size: size * (.9 + detailRandom() * .2), flip: offset < 0 ? -1 : 1, band: 0 });
    }
  }
  // A fixed budget of local strata follows the climb, regardless of world size.
  const strata = worldScale > 1 ? route.slice(1, -1).map((anchor, index) => {
    const next = route[index + 2];
    const distance = next.elevation - anchor.elevation;
    const center = (anchor.x + next.x) / 2;
    const paths: string[] = [];
    for (let i = 0; i < 8; i++) {
      const x = center + (detailRandom() - .5) * width * .15;
      const elevation = anchor.elevation + detailRandom() * distance;
      const span = width * (.009 + detailRandom() * .042);
      const rise = span * (.1 + detailRandom() * .35);
      paths.push(path([{ x: x - span, elevation: elevation - rise },
        { x, elevation }, { x: x + span, elevation: elevation + rise * .3 },
        { x: x + span * .22, elevation: elevation - rise * .57 }]));
    }
    return { path: paths.join(" "), floor: Math.min(anchor.elevation, next.elevation) - width * .024,
      ceiling: Math.max(anchor.elevation, next.elevation) + width * .024 };
  }) : [];
  const local = { worldScale, strata, shelter, alpine, ground,
    objects: localObjects.filter(({ point }) => footprintContains(localFootprint, point)) };
  if (!alpine) return { ...original, ...local };
  return {
    ...original, ...local, outline: alpine.outline, footprint: alpine.footprint, bounds: alpine.bounds,
    snowFloor: alpine.snowFloor,
  };
}
