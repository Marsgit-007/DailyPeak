import { seededRandom } from "./terrain";
import { altitudeZones, blend, soften, traversalFocus, traversalWorld, zoneBlend } from "./vertical-traversal";

export const sectionMetres = 160;
export const sectionSlots = 10;
export const terrainCacheLimit = 64;
const segments = 8;
export const sectionPaint = ["edge", "wall", "buttress", "relief", "shelf", "snow", "pine", "grass", "flowers", "water", "ice", "wildlife"] as const;
type Paint = typeof sectionPaint[number];
// Broad forms, broken strata, and an inclination for each zone.
const geology = [[76, 14, .13], [119, 24, .30], [193, 53, .77], [130, 25, .32],
  [170, 31, .51], [224, 23, .16], [262, 45, .65]] as const;

export function traversalBiome(altitude: number) {
  const zone = zoneBlend(altitude);
  const low = altitudeZones[zone.low];
  const high = altitudeZones[zone.high];
  return {
    ...zone, life: blend(low.life, high.life, zone.mix), snowy: blend(low.snow, high.snow, zone.mix),
    cloud: blend(low.cloud, high.cloud, zone.mix), wind: blend(low.wind, high.wind, zone.mix),
  };
}

const point = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const polygon = (...points: string[]) => `M${points.join("L")}Z`;

function rimSampler(seed: string) {
  const samples = new Map<number, number>();
  return (sample: number) => {
    const cached = samples.get(sample);
    if (cached !== undefined) return cached;
    const grain = (division: number) => {
      const index = Math.floor(sample / division);
      const at = (index: number) => seededRandom(`traversal/rim/${seed}/${division}/${index}`)();
      return blend(at(index), at(index + 1), soften(sample / division - index)) - .5;
    };
    const elevation = sample * sectionMetres / segments;
    const { low, high, mix } = zoneBlend(elevation);
    const broad = blend(geology[low][0], geology[high][0], mix);
    const strata = blend(geology[low][1], geology[high][1], mix);
    const lean = blend(geology[low][2], geology[high][2], mix);
    const summitAir = soften((elevation - traversalWorld.maximum + 85) / 290) * 185;
    const raw = grain(29) * broad + grain(11) * (broad * .54) + grain(4) * strata
      + (grain(2) + grain(1) * .19) * strata * lean + summitAir;
    // Keep the seeded silhouette inside the fixed portrait composition, including the summit.
    const reach = 54 * (.25 + .75 * soften(elevation / 330));
    const rim = reach * Math.tanh(raw / reach);
    if (samples.size >= 640) samples.delete(samples.keys().next().value!);
    samples.set(sample, rim);
    return rim;
  };
}

function buildSection(seed: string, index: number, edgeAt: ReturnType<typeof rimSampler>) {
  const random = seededRandom(`traversal/${seed}/${index}`);
  // Neighbours sample the same world lattice at both shared edges.
  const edge = Array.from({ length: segments + 1 }, (_, i) => edgeAt(index * segments + i));
  const step = sectionMetres / segments;
  const at = (metres: number) => {
    if (metres >= sectionMetres) return edge[segments];
    const pos = Math.max(0, Math.min(segments, metres / step));
    const i = Math.min(segments - 1, Math.floor(pos));
    return blend(edge[i], edge[i + 1], pos - i);
  };
  const altitude = (index + .5) * sectionMetres;
  const biome = traversalBiome(altitude);
  const incline = blend(geology[biome.low][2], geology[biome.high][2], biome.mix);
  const wall = (rim: number[], inset = 0) => polygon(
    point(rim[0] + inset, .45), ...rim.map((x, i) => point(x + inset, -i * step)),
    point(rim[segments] + inset, -sectionMetres - .45), point(3000, -sectionMetres - .45), point(3000, .45),
  );
  const paths = Object.fromEntries(sectionPaint.map((key) => [key, ""])) as Record<Paint, string>;
  paths.edge = wall(edge, -38);
  paths.wall = wall(edge);
  const buttress = edge.map((x, i) => Math.max(x + 9, x * .46 + edgeAt(index * segments + i + 11) * .52 + 78));
  paths.buttress = wall(buttress);

  for (let k = 0; k < 3; k++) {
    const y = 20 + k * 49 + (random() - .5) * 26;
    const inset = 7 + random() ** 1.8 * 83;
    const reach = 39 + random() * (110 + incline * 75);
    const rise = 8 + random() * (9 + incline * 34);
    const x = Math.max(at(y - rise * .65), at(y), at(y + rise)) + inset;
    const shoulder = reach * (.26 + random() * .24);
    paths.relief += `M${point(x, -y)}Q${point(x + shoulder * .47, -y - rise * .21)} ${point(x + shoulder, -y - rise)}
      L${point(x + reach * .78, -y - rise * .92)} ${point(x + reach, -y - rise * .44)}
      Q${point(x + shoulder, -y + rise * .68)} ${point(x + 7, -y + rise * .29)}Z`;
    const ledge = at(y);
    const seam = 28 + random() * 61;
    if (k === 0 || (k === 2 && incline > .59)) {
      paths.shelf += `M${point(ledge, -y + 1)}Q${point(ledge + seam * .29, -y - rise * .42)} ${point(ledge + seam, -y - rise * .52)}
        Q${point(ledge + seam * .57, -y + rise * .22)} ${point(ledge + seam * .19, -y + rise * .39)}Z`;
    }
    if (biome.snowy > .02 && (k !== 1 || random() > .53)) {
      const snowX = Math.max(x + 2, at(y + rise) + 6);
      paths.snow += `M${point(snowX, -y - rise * .45)}Q${point(snowX + shoulder * .5, -y - rise * 1.16)} ${point(snowX + shoulder, -y - rise)}
        T${point(snowX + reach, -y - rise * .66)}Q${point(snowX + reach * .78, -y - rise * .6)} ${point(snowX + reach * .56, -y - rise * .51)}
        T${point(snowX + shoulder * .52, -y + rise * .08)}Q${point(snowX + shoulder * .18, -y - rise * .03)} ${point(snowX, -y - rise * .45)}Z`;
    }
    const size = 12 + random() ** 1.7 * 25;
    const rooted = ledge + 12 + random() * 43;
    const base = -y - 2;
    paths.pine += polygon(point(rooted, base - size), point(rooted + size * .16, base - size * .66),
      point(rooted + size * .11, base - size * .68), point(rooted + size * .24, base - size * .26),
      point(rooted + 2, base - 5), point(rooted + 2, base), point(rooted - 2, base),
      point(rooted - 2, base - 5), point(rooted - size * .24, base - size * .24),
      point(rooted - size * .12, base - size * .64), point(rooted - size * .17, base - size * .61));
    paths.grass += polygon(point(rooted + 16, base), point(rooted + 11, base - 9), point(rooted + 18, base - 5),
      point(rooted + 23, base - 10), point(rooted + 21, base));
    paths.flowers += `M${point(rooted + 11, base - 10)}a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0Z`;
  }
  if (random() > .66 || (altitude > 4120 && altitude < 5890 && random() > .36)) {
    const elevation = 92 + random() * 49;
    const x = at(elevation) + 65 + random() * 70;
    const drop = 31 + random() * 45;
    const drift = (random() - .57) * 24;
    paths.water = `M${point(x, -elevation)}q${point(drift * .3, drop * .38)} ${point(drift, drop * .65)}t${point(drift * 1.2, drop * .29)}`;
    paths.ice = `M${point(x - 5, -elevation)}q13 1 26 -4q-7 11 -8 23
      Q${point(x + 12 + drift, -elevation + drop * .71)} ${point(x + 15 + drift, -elevation + drop)}
      Q${point(x - 2 + drift, -elevation + drop - 5)} ${point(x - 4 + drift, -elevation + drop * .60)}
      Q${point(x + 2, -elevation + 13)} ${point(x - 5, -elevation)}Z`;
  }
  const x = at(105) - 12 - random() * 106;
  const y = -34 - random() * 101;
  paths.wildlife = index < 2
    ? `M${point(x, y)}q-9 -11 -5 -11q5 1 6 8q5-8 9-6q2 4-10 9Z`
    : index < 7
      ? index % 2 === 0 ? `M${point(at(96) + 11, -96)}l5-11 14-1 6-6-1-7 6 4 6 2-1 4-7 1-3 10
        -3 7-3 1 1-9-11 1-1 10h-3l-1-9Z` : ""
      : `M${point(x, y)}q-12-13-26-9q15 2 22 12q8 4 13-2q9-6 18-3q-8-5-19 0Z`;
  const forest = soften(altitude / 250) * (1 - soften((altitude - 775) / 550));
  const waterfall = soften((altitude - 730) / 410) * (1 - soften((altitude - 5900) / 780));
  const fauna = 1 - soften((altitude - 2550) / 1500);
  const strengths: Record<Paint, number> = {
    edge: 1, wall: 1, buttress: 1, relief: .42, shelf: .52, snow: biome.snowy * .86, pine: biome.life * forest,
    grass: biome.life * .72, flowers: biome.life * (1 - forest * .86), water: waterfall * (1 - biome.snowy * .91),
    ice: biome.snowy * .78, wildlife: fauna * (.55 + biome.life * .35),
  };
  const opacity = Object.fromEntries(sectionPaint.map((key) => [
    key, strengths[key] > .004 && paths[key] ? strengths[key].toFixed(3) : "",
  ])) as Record<Paint, string>;
  const bareWildlifeOpacity = paths.wildlife && fauna * .55 > .004 ? (fauna * .55).toFixed(3) : "";
  return { paths, at, opacity, bareWildlifeOpacity };
}

export function makeTraversalTerrain(seed: string) {
  const cache = new Map<number, ReturnType<typeof buildSection>>();
  const sample = rimSampler(seed);
  let builds = 0;
  let prepared = 0;
  let preparationMs = 0;
  const get = (index: number) => {
    let section = cache.get(index);
    if (section) {
      cache.delete(index);
      cache.set(index, section);
      return section;
    }
    if (cache.size >= terrainCacheLimit) cache.delete(cache.keys().next().value!);
    section = buildSection(seed, index, sample);
    cache.set(index, section);
    builds++;
    return section;
  };
  return Object.assign(get, {
    has: (index: number) => cache.has(index),
    prepare: (index: number) => {
      if (cache.has(index)) return;
      const started = performance.now();
      get(index);
      preparationMs += performance.now() - started;
      prepared++;
    },
    stats: () => ({ cached: cache.size, prepared, onDemand: builds - prepared, preparationMs }),
    rim: (altitude: number) => {
      const coordinate = altitude * segments / sectionMetres;
      const index = Math.floor(coordinate);
      const remainder = coordinate - index;
      return remainder === 0 ? sample(index) : blend(sample(index), sample(index + 1), remainder);
    },
  });
}

export type TraversalTerrain = ReturnType<typeof makeTraversalTerrain>;

export function sectionIndex(altitude: number) { return Math.floor(altitude / sectionMetres); }

export type TerrainWindow = { first: number; last: number };

export function traversalWindow(altitude: number, scale: number): TerrainWindow {
  return {
    first: Math.max(0, sectionIndex(altitude - (1024 - traversalFocus) / scale)),
    last: sectionIndex(altitude + (traversalFocus + 24) / scale),
  };
}

export function bufferedTraversalWindow(view: TerrainWindow, lead: TerrainWindow, ascending: boolean): TerrainWindow {
  const spare = sectionSlots - (view.last - view.first + 1);
  if (ascending) {
    const ahead = Math.min(spare, lead.last - view.last + 1);
    return { first: Math.max(0, view.first - Math.min(1, spare - ahead)), last: view.last + ahead };
  }
  const ahead = Math.min(view.first, spare, view.first - lead.first + 1);
  return { first: view.first - ahead, last: view.last + Math.min(1, spare - ahead) };
}
