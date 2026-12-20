const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(outputText, filename);
};

const { defaultKinetic, kineticPresets, KineticAscent, parseOutcomes, simulateElevation } = require("../../../environment/kinetic-ascent.ts");
const { generateMountain, defaultMountain } = require("../../../environment/main-mountain.ts");
const { projectAscent, projectKinetic } = require("../../../environment/cinematic-camera.ts");

assert.deepEqual(parseOutcomes("c, i d"), ["correct", "incorrect", "duplicate"]);
assert.equal(parseOutcomes("wrong"), undefined);
assert.equal(parseOutcomes("CCCCCCCCCCC"), undefined);
assert.equal(parseOutcomes(kineticPresets["Seven correct"]).length, 7);
const cues = [];
const motion = new KineticAscent(500, 900, 900, 500, (cue) => cues.push(cue));
const tick = (frames, callback = () => {}) => {
  for (let i = 0; i < frames; i++) {
    motion.step(1 / 60, defaultKinetic, false);
    assert.ok(motion.elevation >= 500 && motion.elevation <= 900);
    callback(motion.elevation);
  }
};
for (let streak = 1; streak <= 10; streak++) {
  motion.moveTo(simulateElevation(500, 900, streak * 10), "correct");
  tick(18, (elevation) => assert.ok(elevation <= motion.target));
}
tick(240);
assert.deepEqual([motion.elevation, motion.velocity, motion.targetVelocity], [900, 0, 0]);
motion.arrived();
assert.ok(cues.includes("momentum increase") && cues.includes("high-speed ascent") && cues.includes("arrival at next stage"));
motion.moveTo(600, "incorrect");
let previous = 900;
tick(360, (elevation) => {
  assert.ok(elevation <= previous && elevation >= 600);
  previous = elevation;
});
assert.equal(motion.elevation, 600);
assert.ok(cues.includes("momentum interruption"));
motion.moveTo(700, "correct");
motion.step(0, defaultKinetic, true);
assert.deepEqual([motion.elevation, motion.velocity], [700, 0]);
motion.reportCloud(.25);
motion.reportCloud(.6);
assert.equal(cues.filter((cue) => cue === "cloud passage").length, 1);
assert.equal(simulateElevation(500, 900, -10), 500);
assert.equal(simulateElevation(500, 900, -10 + 10 + 10), 540);

for (const archetype of ["alpine", "emerald", "twin"]) {
  const world = generateMountain({ ...defaultMountain, archetype });
  const original = generateMountain({ ...defaultMountain, archetype, worldScale: 1 });
  assert.equal(world.height / original.height, 10);
  assert.equal(world.shelter.size, original.shelter.size);
  assert.ok(world.strata.length > 0);
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    for (const position of [0, .5, 1, 1.35, 2]) {
      const frame = { position };
      const wide = projectAscent(world, frame, viewport, 100);
      assert.deepEqual(projectKinetic(world, frame, viewport, 1), wide);
      for (const magnification of [1.5, 2, 2.5]) {
        const close = projectKinetic(world, frame, viewport, magnification);
        assert.equal(close.target.elevation, wide.target.elevation);
        assert.ok(close.scale > wide.scale * magnification);
      }
    }
    const camp = projectKinetic(world, { position: 0 }, viewport, 2);
    const tentWidth = camp.scale * world.shelter.size * 1.79 / viewport.width;
    assert.ok(tentWidth >= .25 && tentWidth <= .40);
    const summit = projectKinetic(world, { position: 2 }, viewport, 2);
    const final = projectKinetic(world, { position: 3 }, viewport, 2);
    assert.ok(summit.scale > final.scale * 8);
    assert.equal(final.scale, projectAscent(world, { position: 3 }, viewport, 100).scale);
    assert.deepEqual(final.target, projectAscent(world, { position: 3 }, viewport, 100).target);
  }
}
console.log("Verified momentum, signed elevation balance, slips, recovery, bounds, effects and zoom invariance.");

const { altitudeZones, defaultTraversal, traversalScale, traversalScrollPresets, VerticalTraversal, zoneAt, zoneBlend } =
  require("../../../environment/vertical-traversal.ts");
const { makeTraversalTerrain, sectionMetres, sectionSlots, terrainCacheLimit, traversalWindow, bufferedTraversalWindow } =
  require("../../../environment/vertical-terrain.ts");
const { traversalPreparationPlan } = require("../../../environment/traversal-preparation.ts");
const traversal = new VerticalTraversal();
const visited = new Set();
let peak = 0;
traversal.subscribe(({ zone, velocity }) => {
  visited.add(zone);
  peak = Math.max(peak, velocity);
});
const finish = (reduced = false) => {
  for (let frame = 0; frame < 1000 && traversal.getFrame().running; frame++) {
    traversal.advance(1 / 60, defaultTraversal, reduced);
  }
  assert.equal(traversal.getFrame().running, false);
};
const correct = { delta: defaultTraversal.gain, outcome: "correct" };
traversal.run(800, [correct]);
finish();
assert.equal(traversal.getFrame().altitude, 1400);
const singlePeak = peak;
traversal.run(800, Array(10).fill(correct));
finish();
assert.equal(traversal.getFrame().altitude, 6800);
assert.ok(peak > singlePeak * 2);
assert.deepEqual([...visited], [0, 1, 2, 3, 4, 5]);
traversal.run(800, [{ delta: -300, outcome: "incorrect" }]);
traversal.advance(1 / 60, defaultTraversal, false);
assert.equal(traversal.getFrame().earned, 500);
assert.ok(traversal.getFrame().altitude > 500 && traversal.getFrame().velocity < 0);
finish();
assert.equal(traversal.getFrame().altitude, 500);
traversal.run(7700, [{ delta: 9999, outcome: "correct" }]);
finish(true);
assert.deepEqual([traversal.getFrame().altitude, traversal.getFrame().zone, traversal.getFrame().velocity], [10000, 6, 0]);
for (const [index, { from }] of altitudeZones.entries()) {
  assert.equal(zoneAt(from), index);
  if (index > 0) assert.deepEqual(zoneBlend(from), { low: index - 1, high: index, mix: .5 });
}
for (const seed of ["camp", "alpine", "dusk"]) {
  const terrain = makeTraversalTerrain(seed);
  const second = makeTraversalTerrain(seed);
  for (let section = -2; section <= 64; section++) {
    assert.equal(terrain(section).at(sectionMetres), terrain(section + 1).at(0));
    assert.deepEqual(terrain(section).paths, second(section).paths);
    assert.ok(Math.abs(terrain.rim(section * sectionMetres + 43) - terrain(section).at(43)) < 1e-8);
    assert.ok(Math.abs(terrain.rim(section * sectionMetres + 43)) <= 54);
  }
}
console.log("Verified traversal targets, descent, reduced motion, zone blending and deterministic section joins.");

function inspectGoat(start, steps, target, reduced = false) {
  const traversal = new VerticalTraversal();
  const phases = [];
  let previous = "";
  traversal.run(start, steps);
  for (let i = 0; i < 1200; i++) {
    traversal.advance(1 / 60, defaultTraversal, reduced);
    const { goat, altitude, running } = traversal.getFrame();
    if (goat.phase !== previous) phases.push(goat.phase);
    previous = goat.phase;
    if (goat.phase === "departure" || goat.phase === "offscreen") assert.equal(goat.altitude, start);
    if (goat.phase === "arrival" || goat.phase === "climbing") {
      assert.equal(altitude, target);
      assert.equal(running, false);
      assert.equal(goat.ledge, target);
    }
    if (goat.phase === "settled") {
      assert.equal(altitude, target);
      assert.equal(goat.altitude, target);
      return phases;
    }
  }
  assert.fail("Goat presentation failed to settle");
}
const departureAndArrival = ["departure", "offscreen", "arrival", "climbing", "settled"];
assert.deepEqual(inspectGoat(800, Array(10).fill(correct), 6800), departureAndArrival);
assert.deepEqual(inspectGoat(4600, Array(3).fill({ delta: -300, outcome: "incorrect" }), 3700), departureAndArrival);
assert.deepEqual(inspectGoat(0, [{ delta: 100 }], 100), ["departure", "arrival", "climbing", "settled"]);
assert.deepEqual(inspectGoat(0, [{ delta: 100 }], 100, true), ["settled"]);
console.log("Verified world-space departure, hidden traversal, single local re-entry, and reduced-motion settlement.");

assert.equal(defaultTraversal.scrollPreset, "Extreme");
const defaultPlaybackRate = traversalScrollPresets.Extreme / traversalScrollPresets.Original;
for (const hz of [30, 60, 120]) {
  const traversal = new VerticalTraversal();
  traversal.run(800, Array(10).fill(correct));
  let peak = 0;
  for (let i = 0; i < 8 * hz && traversal.getFrame().running; i++) {
    const before = traversal.getFrame().altitude;
    traversal.advance(i === hz ? .18 : 1 / hz, defaultTraversal, false);
    const { altitude, velocity } = traversal.getFrame();
    assert.ok(altitude - before <= 100 * defaultPlaybackRate + .001, "one stalled callback respects the motion budget");
    peak = Math.max(peak, velocity);
  }
  assert.equal(traversal.getFrame().altitude, 6800);
  assert.ok(Math.abs(peak - 2400 * defaultPlaybackRate) < .1);
}
console.log("Verified unchanged speed and distance at 30, 60, and 120 Hz with an injected stall.");

for (const scrollScale of [.65, 1, 1.6]) {
  for (const [scale, altitudeFactor] of [[2.45 * scrollScale, 1], [2.45 * scrollScale * .62, .73]]) {
    const start = traversalWindow(0, scale);
    const firstAscent = traversalWindow(100 * altitudeFactor, scale);
    const resident = bufferedTraversalWindow(start, start, true);
    assert.ok(resident.first <= firstAscent.first && resident.last >= firstAscent.last);
    for (const altitude of [0, 500, 2500, 3900, 8000, 10000]) {
      for (const offset of [-200, 0, 200]) {
        const view = traversalWindow(altitude * altitudeFactor, scale);
        const lead = traversalWindow(Math.max(0, altitude + offset) * altitudeFactor, scale);
        const buffered = bufferedTraversalWindow(view, lead, offset >= 0);
        assert.ok(buffered.first <= view.first && buffered.last >= view.last);
        assert.ok(buffered.last - buffered.first + 1 <= sectionSlots);
      }
    }
  }
}
console.log("Verified the short ascent is fully resident and both terrain layers stay within their slot budgets.");

for (const hz of [30, 60, 120]) {
  let previousDuration = 0;
  for (const [scrollPreset, referencePixels] of Object.entries(traversalScrollPresets)) {
    const options = { ...defaultTraversal, scrollPreset };
    const preview = new VerticalTraversal();
    const zones = new Set();
    const earned = new Set();
    let peak = 0;
    let frames = 0;
    preview.run(800, Array(10).fill(correct));
    while (preview.getFrame().running && frames < 30 * hz) {
      preview.advance(1 / hz, options, false);
      const frame = preview.getFrame();
      zones.add(frame.zone);
      earned.add(frame.earned);
      peak = Math.max(peak, frame.velocity);
      frames++;
    }
    assert.equal(preview.getFrame().altitude, 6800);
    assert.deepEqual([...zones], [1, 2, 3, 4, 5]);
    assert.deepEqual([...earned], Array.from({ length: 10 }, (_, i) => 1400 + 600 * i));
    // Project the time-based peak into a reference frame on a 900 px viewport.
    assert.ok(Math.abs(peak * traversalScale(options.scroll) * .9 / 60 - referencePixels) < 1);
    assert.ok(frames / hz > previousDuration);
    previousDuration = frames / hz;
  }
}
console.log("Verified all visual scrolling presets preserve each earned altitude and zone at 30, 60 and 120 Hz.");

const preparedTerrain = makeTraversalTerrain("04192");
const coldTerrain = makeTraversalTerrain("04192");
const plan = traversalPreparationPlan(0, 800, 600, traversalScale(100));
assert.equal(plan[0], 0);
assert.ok(plan.length < terrainCacheLimit);
for (const section of plan) preparedTerrain.prepare(section);
assert.equal(preparedTerrain.stats().prepared, plan.length);
for (const section of plan) assert.deepEqual(preparedTerrain(section).paths, coldTerrain(section).paths);
assert.equal(preparedTerrain.stats().onDemand, 0);
for (let section = 0; section < terrainCacheLimit + 6; section++) preparedTerrain(section);
assert.equal(preparedTerrain.stats().cached, terrainCacheLimit);
assert.equal(makeTraversalTerrain("another-seed").stats().cached, 0);
console.log("Verified deterministic idle preparation and a bounded terrain cache across seeds.");

const { goatDesigns, snowballVersions } = require("../../../environment/goat-designs.ts");
const { GoatAnimation, defaultGoat, goatLeg, goatStep, previewGoat } = require("../../../environment/goat-motion.ts");
assert.equal(new Set(Object.values(goatDesigns).map(({ body }) => body)).size, 3);
const [originalSnowball, refinedSnowball] = snowballVersions.map((key) => goatDesigns[key]);
assert.equal(defaultGoat.concept, "snowball-refined");
for (const key of ["body", "hips", "hooves", "limb", "headPivot", "earPivot", "tailPivot"]) {
  assert.deepEqual(refinedSnowball[key], originalSnowball[key]);
}
for (const key of ["head", "horns", "ears", "muzzle", "chinTuft", "hoofCleft"]) {
  assert.notDeepEqual(refinedSnowball[key], originalSnowball[key]);
}
for (const goat of Object.values(goatDesigns)) {
  goat.hips.forEach((hip, index) => {
    const goal = goat.hooves[index];
    const stance = goatLeg(hip, [goal, 0], 0, 0, index % 2 ? -1 : 1, goat.limb);
    assert.ok(Math.abs(stance.footX - goal) < 1e-8 && Math.abs(stance.footY) < 1e-8);
    assert.ok(Object.values(stance).every(Number.isFinite));
  });
  assert.ok(goat.limb.upper + goat.limb.lower < 37 && goat.limb.ankle >= 3.5);
}
assert.equal(goatStep(0, 0, 1, false)[1], 0);
assert.ok(goatStep(0, 20, 1, false)[1] < 0);
for (const clip of ["walk", "climb", "leap", "settle"]) {
  assert.equal(previewGoat(clip, .3).clip, clip);
  assert.equal(previewGoat(clip, 3).clip, "idle");
}
const actor = new GoatAnimation();
const elapsed = [];
const stopActor = actor.subscribe((seconds) => elapsed.push(seconds));
actor.play("climb");
actor.advance(.015);
stopActor();
actor.advance(.015);
assert.deepEqual(elapsed, [0, .015]);
console.log("Verified original goat silhouettes, planted neutral hooves, gait swing, and shared clip timing.");
