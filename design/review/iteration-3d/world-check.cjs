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

const { alpineTreatments, generateMountain, defaultMountain, mountainArchetypes } = require("../../../environment/main-mountain.ts");
const { mountainCamera, defaultCamera, project } = require("../../../environment/mountain-camera.ts");
const { ascentTarget, positionAtElevation, projectAscent } = require("../../../environment/cinematic-camera.ts");
const { projectReveal, defaultReveal, revealPacing } = require("../../../environment/summit-reveal.ts");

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
    function verifyGround(camera) {
      const { left, right, floor } = world.ground.extent;
      const west = project(camera, { x: left, elevation: floor });
      const east = project(camera, { x: right, elevation: floor });
      assert.ok(west.x < 0 && east.x > 1000 && west.y > 1000 && east.y > 1000);
    }
    for (const framing of ["base", "ridge", "summit", "full"]) {
      const camera = mountainCamera(world, { ...defaultCamera, framing }, viewport);
      verifyGround(camera);
      const top = project(camera, world.summit);
      if (framing === "base" || framing === "ridge") assert.ok(top.y < 0);
      else assert.ok(top.y > 0 && top.x > 0 && top.x < 1000);
      if (framing === "full") {
        const crest = world.alpine ? world.footprint.filter((point) => point.elevation > world.height * .34) : world.footprint;
        assert.ok(crest.every((point) => Object.values(project(camera, point)).every((v) => v > 0 && v < 1000)));
      }
    }
    let elevation = -Infinity;
    for (let step = 0; step <= 40; step++) {
      const position = step / 20;
      const point = ascentTarget(world, position);
      assert.ok(point.elevation > elevation);
      elevation = point.elevation;
      assert.ok(Math.abs(positionAtElevation(world, point.elevation / world.height) - position) < 1e-9);
      const frame = projectAscent(world, { position }, viewport, 100);
      const target = project(frame, point);
      assert.ok(target.x > 0 && target.x < 1000 && target.y > 0 && target.y < 1000);
      if (step % 20 === 0) {
        const framing = ["base", "ridge", "summit"][step / 20];
        assert.deepEqual(point, world.anchors[framing]);
        assert.deepEqual(frame, mountainCamera(world, { ...defaultCamera, framing }, viewport));
      }
    }
    const summit = projectAscent(world, { position: 2 }, viewport, 100);
    for (const pacing of Object.keys(revealPacing)) {
      const options = { ...defaultReveal, pacing };
      assert.deepEqual(projectReveal(world, summit, 0, options), summit);
      assert.ok(projectReveal(world, summit, revealPacing[pacing].rise, options).target.elevation > world.summit.elevation);
      const final = projectReveal(world, summit, 1, options);
      verifyGround(final);
      assert.ok(final.scale < summit.scale);
      assert.ok(world.footprint.every((point) => Object.values(project(final, point)).every((value) => value > 0 && value < 1000)));
    }
  }
}

let count = 0;
const variants = Object.keys(mountainArchetypes).flatMap((archetype) =>
  (archetype === "alpine" ? Object.keys(alpineTreatments) : [undefined]).map((treatment) => ({ archetype, treatment })));
for (const { archetype, treatment } of variants) {
  for (let i = 0; i < 40; i++) {
    const spec = {
      ...defaultMountain, archetype, treatment, seed: "review-" + i,
      height: 70 + i % 8 * 10, width: 140 - i % 8 * 10, ruggedness: i % 11 * 10,
    };
    const world = generateMountain(spec);
    assert.deepEqual(world, generateMountain({ ...spec }));
    assert.notEqual(world.outline, generateMountain({ ...spec, seed: "variation" }).outline);
    assert.ok(world.objects.some((item) => item.kind === "shelter"));
    if (world.alpine) {
      const original = generateMountain({ ...spec, treatment: "original" });
      assert.deepEqual(world.anchors, original.anchors);
      assert.deepEqual(world.route, original.route);
      assert.ok(world.objects.every(({ point }) => inside(point, world.footprint)));
      assert.equal(generateMountain({ ...spec, snow: 0 }).snowFloor, Infinity);
    }
    verifyRoute(world, spec);
    verifyCameras(world);
    count++;
  }
}
console.log("Verified terrain, anchors, route containment and responsive framing across", count, "seeded configurations.");
