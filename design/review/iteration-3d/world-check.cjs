const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  module._compile(outputText, filename);
};

const { generateMountain, defaultMountain, mountainArchetypes } = require("../../../environment/main-mountain.ts");
const { mountainCamera, defaultCamera, project } = require("../../../environment/mountain-camera.ts");

function inside(point, polygon) {
  let crossings = 0;
  for (const [i, a] of polygon.entries()) {
    const b = polygon[(i + 1) % polygon.length];
    if ((a.elevation > point.elevation) === (b.elevation > point.elevation)) continue;
    const edge = a.x + (b.x - a.x) * (point.elevation - a.elevation) / (b.elevation - a.elevation);
    if (edge > point.x) crossings++;
  }
  return crossings % 2 === 1;
}

function verifyRoute(world, spec) {
  assert.equal(world.route.length, 13);
  assert.deepEqual(world.route[0], world.anchors.base);
  assert.ok(world.route.includes(world.anchors.ridge));
  assert.deepEqual(world.route.at(-1), world.summit);
  assert.ok(world.footprint.every((point) => point.elevation <= world.summit.elevation));
  for (const [segment, a] of world.route.slice(0, -1).entries()) {
    const b = world.route[segment + 1];
    for (let step = 0; step < 10; step++) {
      const t = step / 10;
      const point = { x: a.x + (b.x - a.x) * t, elevation: a.elevation + (b.elevation - a.elevation) * t };
      assert.ok(inside(point, world.footprint),
        `${spec.archetype}: route leaves mountain at segment ${segment}, seed ${spec.seed}`);
    }
  }
}

function verifyCameras(world) {
  const viewports = [{ width: 320, height: 640 }, { width: 1440, height: 900 }, { width: 844, height: 390 }];
  for (const viewport of viewports) {
    for (const framing of ["base", "ridge", "summit", "full"]) {
      const camera = mountainCamera(world, { ...defaultCamera, framing }, viewport);
      const top = project(camera, world.summit);
      if (framing === "base" || framing === "ridge") assert.ok(top.y < 0);
      else assert.ok(top.y > 0 && top.x > 0 && top.x < 1000);
      if (framing === "full") {
        assert.ok(world.footprint.every((point) => Object.values(project(camera, point)).every((v) => v > 0 && v < 1000)));
      }
    }
  }
}

let count = 0;
for (const archetype of Object.keys(mountainArchetypes)) {
  for (let i = 0; i < 40; i++) {
    const spec = {
      ...defaultMountain, archetype, seed: "review-" + i,
      height: 70 + i % 8 * 10, width: 140 - i % 8 * 10, ruggedness: i % 11 * 10,
    };
    const world = generateMountain(spec);
    assert.deepEqual(world, generateMountain({ ...spec }));
    assert.notEqual(world.outline, generateMountain({ ...spec, seed: "variation" }).outline);
    assert.ok(world.objects.some((item) => item.kind === "shelter"));
    verifyRoute(world, spec);
    verifyCameras(world);
    count++;
  }
}
console.log("Verified terrain, anchors, route containment and responsive framing across", count, "seeded configurations.");
