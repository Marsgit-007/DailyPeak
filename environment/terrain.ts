import type { TerrainSettings } from "./settings";

type Point = { x: number; y: number };
type Tree = Point & { size: number; width: number };

export type Ridge = {
  depth: number;
  top: number;
  path: string;
  trees: { path: string; x: number; y: number; band: number; density: number }[];
};

export const worldSize = 1000;

export function seededRandom(seed: string) {
  let state = 2166136261;
  for (const character of seed) {
    state = Math.imul(state ^ character.codePointAt(0)!, 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let hash = Math.imul(state ^ (state >>> 15), 1 | state);
    hash ^= hash + Math.imul(hash ^ (hash >>> 7), 61 | hash);
    return ((hash ^ (hash >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number) => Math.round(value * 10) / 10;
const mix = (start: number, end: number, amount: number) => start + (end - start) * amount;

function noise(samples: number[], x: number, frequency: number) {
  const index = (x / worldSize + 0.5) * frequency;
  const left = Math.floor(index);
  const fraction = index - left;
  const smooth = fraction * fraction * (3 - 2 * fraction);
  return mix(samples[left], samples[left + 1], smooth);
}

function treePath({ x, y, size, width }: Tree, aspect: number) {
  const half = size * width / aspect;
  return `M${round(x)} ${round(y - size)} l${round(half * 0.62)} ${round(size * 0.53)} h${round(-half * 0.17)} l${round(half * 0.55)} ${round(size * 0.37)} H${round(x + half * 0.12)} v${round(size * 0.12)} h${round(-half * 0.24)} v${round(-size * 0.12)} H${round(x - half)} l${round(half * 0.55)} ${round(-size * 0.37)} h${round(-half * 0.17)} Z`;
}

export function generateTerrain({ seed, layers, height, ruggedness }: TerrainSettings, aspect: number): Ridge[] {
  const sharpness = ruggedness / 100;
  const portrait = Math.min(1, Math.max(0, (1.15 - aspect) / 0.55));

  return Array.from({ length: layers }, (_, index) => {
    const depth = index / (layers - 1);
    const random = seededRandom(`${seed}/ridge/${index}/v1`);
    const samples = Array.from({ length: 75 }, () => random() * 2 - 1);
    const summitX = 115 + random() * 790;
    const shoulderX = summitX + (summitX > 570 ? -1 : 1) * (118 + random() * 85);
    const summitWidth = 80 + random() * 106;
    const phase = random() * Math.PI * 2;
    const side = index % 2 === 0 ? 1 : -1;
    const altitude = (height / 100) * 1.12 + 0.46;
    const amplitude = mix(70, 126, depth) * altitude;
    const baseline = mix(519, 939, depth) - portrait * mix(70, 217, depth);

    const surface = (x: number) => {
      const terrainX = 500 + (x - 500) * mix(1, 0.61, portrait);
      const summit = Math.max(0, 1 - Math.abs(terrainX - summitX) / summitWidth);
      const shoulder = Math.max(0, 1 - Math.abs(terrainX - shoulderX) / (summitWidth * 1.55));
      const profile = Math.pow(summit, mix(2.05, 0.78, sharpness)) * 0.72 + shoulder * 0.26;
      const rolling = noise(samples, terrainX, 5) * 0.45 + Math.sin(terrainX / 248 + phase) * 0.16;
      const grain = noise(samples, terrainX, 16) * (0.09 + sharpness * 0.19)
        + noise(samples, terrainX, 32) * sharpness * 0.065;
      const bank = Math.pow(Math.max(0, side * (x - 520) / 520), 1.4) * depth * (148 + portrait * 36);
      return baseline - amplitude * (profile + rolling + grain) - bank;
    };

    const points = Array.from({ length: 301 }, (_, point) => {
      const x = -100 + point * 4;
      return { x, y: surface(x) };
    });
    const edge = points.map(({ x, y }) => `${x} ${round(y)}`).join(" L");
    const trees: Tree[] = [];
    if (depth >= 0.55) {
      const cluster = side > 0 ? 827 : 107;
      const count = depth === 1 ? 24 : 17;
      for (let tree = 0; tree < count; tree++) {
        const x = cluster + (random() - 0.5) * mix(165, 267, depth);
        const size = (4 + random() * 13) * mix(0.42, 1, depth);
        trees.push({ x, y: surface(x) + 2, size, width: 0.22 + random() * 0.12 });
      }
    }
    return {
      depth,
      top: Math.min(...points.map(({ y }) => y)),
      path: `M${edge} L1100 1060 H-100 Z`,
      trees: trees.map((tree, index) => ({
        path: treePath(tree, aspect), x: round(tree.x), y: round(tree.y),
        band: index % 3, density: ((index * 13 + 3) % trees.length) / trees.length,
      })),
    };
  });
}
