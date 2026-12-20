const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);

const { dailyIdentity, validateMountain } = require("../game/daily.ts");
const { fixtureMountain, fixtureRules, fixtureValidator } = require("../game/fixture.ts");
const { createRunEngine, initialRun } = require("../game/run.ts");
const { applyRun, emptyRun, readRun, restoreRun, runKey, writeRun } = require("../game/storage.ts");
const { baseCampMountain } = require("../game/base-camp-content.ts");
const { baseCampEngine, baseCampRules } = require("../game/base-camp.ts");
const { deadlineClock, remainingMs } = require("../game/timer.ts");
const { CompletionCinematic, defaultCompletion } = require("../environment/completion-cinematic.ts");
const { altitudeZones, defaultTraversal, zoneAt } = require("../environment/vertical-traversal.ts");

const date = new Date("2026-12-20T23:59:59.999Z");
const mountain = fixtureMountain(date);

function run(rules = fixtureRules, engine = createRunEngine(mountain, rules, fixtureValidator)) {
  let saved = emptyRun(engine), time = +date;
  return {
    engine,
    get saved() { return saved; },
    get state() { return saved.state; },
    get time() { return time; },
    send(input, advance = 0) {
      time += advance;
      const result = applyRun(engine, saved, input, time);
      saved = result.saved;
      return result.events.map((event) => event.type);
    },
  };
}

function openBase(attempt, mode = "standard") {
  attempt.send({ type: "start", mode });
  attempt.send({ type: "choose", challenge: "trail" });
  assert.equal(attempt.state.phase, "countdown");
  assert.deepEqual(attempt.send({ type: "tick" }, 3000), ["stageStarted"]);
}
function draft(attempt, submission) {
  return attempt.send({ type: "draft", challenge: attempt.state.challenge, submission });
}
function lock(attempt, advance = 0) {
  return attempt.send({ type: "lock", challenge: attempt.state.challenge }, advance);
}
function finishVisual(attempt) {
  return attempt.send({ type: "visualDone", id: attempt.state.request.id });
}

test("daily identity and content are stable across UTC offsets, then rotate at midnight", () => {
  assert.deepEqual(fixtureMountain(new Date("2026-12-20T16:00:00-07:00")), mountain);
  assert.notEqual(dailyIdentity(new Date(+date + 1)).seed, mountain.seed);
  assert.deepEqual(validateMountain(mountain), []);
  const broken = structuredClone(mountain);
  broken.stages.recall[0].answers[1].aliases.push(" PINE ");
  broken.stages.finalFive.statements[0].true = false;
  broken.stages.impossible[0].options[0].classification = "impossible";
  assert.equal(validateMountain(broken).length, 3);
});

test("authoritative lifecycle rejects bypass, stale inputs, and repeated altitude or visual awards", () => {
  const attempt = run();
  assert.deepEqual(attempt.send({ type: "lock", challenge: "trail" }), []);
  assert.equal(attempt.state, initialRun);
  openBase(attempt);
  attempt.send({ type: "draft", challenge: "weather", submission: { kind: "impossible", option: "snow" } });
  assert.equal(attempt.state.draft.option, null);
  draft(attempt, { kind: "impossible", option: "east" });
  assert.deepEqual(lock(attempt), ["stageResolved", "altitudeChanged"]);
  assert.deepEqual(attempt.send({ type: "lock", challenge: "trail" }), []);
  assert.equal(attempt.state.altitude, 800);
  assert.deepEqual(attempt.send({ type: "continue" }), ["traversalRequested"]);
  assert.deepEqual(attempt.send({ type: "visualDone", id: "wrong-transition" }), []);
  const id = attempt.state.request.id;
  assert.deepEqual(finishVisual(attempt), ["traversalCompleted"]);
  assert.deepEqual(attempt.send({ type: "visualDone", id }), []);
  assert.equal(attempt.state.stage, "recall");
  assert.equal(attempt.state.results.length, 1);
});

test("signed Recall feedback preserves authority, duplicate aliases score once, and only Ridge banks Rope", () => {
  const attempt = run({ ...fixtureRules, altitude: {
    ...fixtureRules.altitude, ridge: { ...fixtureRules.altitude.ridge, gain: 450, loss: 250 },
  } });
  openBase(attempt);
  draft(attempt, { kind: "impossible", option: "west" });
  lock(attempt);
  assert.equal(attempt.state.altitude, 100);
  attempt.send({ type: "continue" });
  finishVisual(attempt);
  attempt.send({ type: "choose", challenge: "permits" });
  attempt.send({ type: "tick" }, 3000);
  draft(attempt, { kind: "recall", guesses: ["Pine", " pine "] });
  assert.deepEqual(attempt.state.draft.guesses, []);
  draft(attempt, { kind: "recall", guesses: ["Pine", "Granite", "Mount Pine", "Alder", "Willow", "Rowan", "Birch", "Juniper"] });
  lock(attempt);
  assert.equal(attempt.state.result.score, 5);
  assert.equal(attempt.state.result.entries[2].classification, "duplicate");
  assert.equal(attempt.state.result.ropeSeconds, 10);
  const expected = 100 + 6 * 450 - 250;
  assert.equal(attempt.state.altitude, expected);
  attempt.send({ type: "continue" });
  const { request } = attempt.state;
  assert.ok(request.steps.some(({ delta }) => delta < 0));
  for (const reduced of [false, true]) {
    const visual = new CompletionCinematic();
    visual.traversal.run(request.from, request.steps);
    for (let i = 0; i < 2400 && visual.traversal.getFrame().running; i++)
      visual.traversal.advance(1 / 60, defaultTraversal, reduced);
    assert.equal(visual.traversal.getFrame().altitude, expected);
    assert.equal(attempt.state.altitude, expected);
  }
  finishVisual(attempt);
  attempt.send({ type: "beginSummit" });
  attempt.send({ type: "tick" }, 3000);
  assert.equal(attempt.state.deadline - attempt.time, 55_000);
  draft(attempt, { kind: "finalFive", statements: ["A", "B", "C", "D", "E"] });
  lock(attempt);
  assert.equal(attempt.state.altitude, expected);
  assert.deepEqual(attempt.send({ type: "continue" }), ["revealRequested"]);
  const visual = new CompletionCinematic();
  visual.play(defaultCompletion.destination, true, expected);
  for (let i = 0; i < 120; i++) visual.advance(1 / 60, defaultCompletion, defaultTraversal, 60, true);
  assert.equal(visual.getStatus().phase, "final");
  assert.deepEqual(finishVisual(attempt), ["revealCompleted", "runSucceeded"]);
  assert.equal(attempt.state.outcome, "succeeded");
  assert.equal(attempt.state.altitude, expected);
});

test("late lock resolves once, failure cannot trigger reveal, and an untouched deadline survives refresh", () => {
  const attempt = run();
  openBase(attempt);
  draft(attempt, { kind: "impossible", option: "east" });
  assert.deepEqual(lock(attempt, 15_000), ["stageResolved"]);
  assert.equal(attempt.state.result.timedOut, true);
  assert.equal(attempt.state.altitude, 0);
  assert.deepEqual(attempt.send({ type: "tick" }, 100), []);
  assert.deepEqual(attempt.send({ type: "continue" }), ["runFailed"]);
  assert.equal(attempt.state.outcome, "failed");
  assert.deepEqual(attempt.send({ type: "start", mode: "standard" }), []);

  const reload = run();
  openBase(reload);
  draft(reload, { kind: "impossible", option: "up" });
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  writeRun(storage, reload.engine, reload.saved);
  assert.deepEqual(readRun(storage, reload.engine), reload.saved);
  const restored = readRun(storage, reload.engine);
  const expired = applyRun(reload.engine, restored, { type: "tick" }, restored.state.deadline);
  assert.equal(expired.saved.state.result.timedOut, true);
  assert.equal(expired.saved.state.result.lockedAt, restored.state.deadline);
  assert.equal(restoreRun("{broken", reload.engine), undefined);
  assert.equal(restoreRun(JSON.stringify({ ...restored.journal, content: "different" }), reload.engine), undefined);
  assert.equal(restoreRun(JSON.stringify({ ...restored.journal,
    entries: [{ at: reload.time, action: { type: "visualDone", id: "unsolicited" } }] }), reload.engine), undefined);
});

test("impossible submission fails immediately after reveal and never requests traversal", () => {
  const attempt = run();
  openBase(attempt, "untimed");
  assert.equal(attempt.state.deadline, null);
  draft(attempt, { kind: "impossible", option: "up" });
  assert.deepEqual(lock(attempt), ["stageResolved"]);
  assert.deepEqual(attempt.send({ type: "continue" }), ["runFailed"]);
  assert.equal(attempt.state.outcome, "failed");
});

test("Ridge timeout saves the draft without Rope, and a failed Summit cannot request a reveal", () => {
  const attempt = run();
  openBase(attempt);
  draft(attempt, { kind: "impossible", option: "east" });
  lock(attempt);
  attempt.send({ type: "continue" });
  finishVisual(attempt);
  attempt.send({ type: "choose", challenge: "permits" });
  attempt.send({ type: "tick" }, 3000);
  draft(attempt, { kind: "recall", guesses: ["Pine", "Alder", "Willow", "Rowan", "Birch"] });
  attempt.send({ type: "tick" }, 60_000);
  assert.equal(attempt.state.result.passed, true);
  assert.equal(attempt.state.result.ropeSeconds, 0);
  attempt.send({ type: "continue" });
  finishVisual(attempt);
  attempt.send({ type: "beginSummit" });
  attempt.send({ type: "tick" }, 3000);
  draft(attempt, { kind: "finalFive", statements: ["A", "B", "F", "G", "H"] });
  lock(attempt);
  assert.equal(attempt.state.result.score, 0);
  assert.deepEqual(attempt.send({ type: "continue" }), ["runFailed"]);
  assert.equal(attempt.state.outcome, "failed");
});

test("visual zones include each lower boundary and the live timer resists backward clock changes", () => {
  altitudeZones.forEach(({ from }, index) => {
    assert.equal(zoneAt(from), index);
    if (index) assert.equal(zoneAt(from - .001), index - 1);
  });
  assert.equal(zoneAt(10000), 6);
  let wall = 10000, monotonic = 100;
  const now = deadlineClock(() => wall, () => monotonic);
  wall -= 500;
  monotonic += 500;
  assert.equal(now(), 10500);
  assert.equal(remainingMs(11000, now()), 500);
  wall = 15000;
  assert.equal(remainingMs(11000, now()), 0);
});

test("a configured first-challenge attempt window excludes category and countdown time", () => {
  const attempt = run({ ...fixtureRules, attempt: {
    starts: "firstTimedChallenge", durationMs: { standard: 30_000, extended: 40_000, untimed: null },
  } });
  attempt.send({ type: "start", mode: "standard" });
  assert.equal(attempt.state.expiresAt, null);
  attempt.send({ type: "choose", challenge: "trail" }, 60_000);
  assert.equal(attempt.state.phase, "countdown");
  attempt.send({ type: "tick" }, 3000);
  assert.equal(attempt.state.expiresAt - attempt.time, 30_000);
  assert.equal(attempt.state.deadline - attempt.time, 15_000);
  draft(attempt, { kind: "impossible", option: "east" });
  lock(attempt);
  attempt.send({ type: "continue" });
  assert.equal(attempt.state.phase, "visual");
  assert.deepEqual(attempt.send({ type: "tick" }, 30_000), ["runFailed"]);
  assert.equal(attempt.state.outcome, "abandoned");
});

const official = baseCampMountain(date);
function officialRun(mode = "standard") {
  const attempt = run(baseCampRules, baseCampEngine(official));
  const [question, other] = official.stages.impossible;
  attempt.send({ type: "start", mode });
  attempt.send({ type: "choose", challenge: question.id }, 30_000);
  attempt.send({ type: "choose", challenge: other.id }, 3000);
  assert.equal(attempt.state.challenge, question.id);
  assert.equal(attempt.state.phase, "countdown");
  assert.equal(attempt.state.expiresAt, null);
  assert.deepEqual(attempt.send({ type: "tick" }, 2000), []);
  assert.deepEqual(attempt.send({ type: "present" }), ["stageStarted"]);
  return { attempt, question, other, answer: (classification, advance) => attempt.send({
    type: "answer", challenge: question.id, option: question.options.find((o) => o.classification === classification).id,
  }, advance) };
}

test("Base Camp rotates six sourced categories, shuffles options deterministically, and keeps practice separate", () => {
  const positions = new Set(), categories = new Set();
  for (let days = 0; days < 18; days++) {
    const day = new Date(+date + days * 86_400_000);
    const daily = baseCampMountain(day);
    assert.deepEqual(daily, baseCampMountain(new Date(day.getTime() - 5000)));
    assert.deepEqual(validateMountain(daily), []);
    for (const question of daily.stages.impossible) {
      assert.ok(question.sources.every(({ url }) => url?.startsWith("https://")));
      categories.add(question.category);
      positions.add(question.options.findIndex((option) => option.classification === "correct"));
    }
  }
  assert.equal(categories.size, 6);
  assert.equal(positions.size, 3);
  const practice = baseCampEngine(baseCampMountain(date, "fixture"));
  assert.notEqual(runKey(practice), runKey(baseCampEngine(official)));
  assert.notEqual(runKey(practice), runKey(run().engine));
});

test("Base Camp correct and plausible answers commit once and recover a Ridge handoff after reload", () => {
  for (const [classification, earned, zone] of [["correct", 800, 1], ["plausibleWrong", 100, 0]]) {
    const { attempt, question, other, answer } = officialRun();
    const deadline = attempt.state.deadline;
    const overall = attempt.state.expiresAt;
    assert.deepEqual(attempt.saved.journal.deadlines, { question: deadline, attempt: overall });
    assert.equal(deadline - attempt.time, 20_000);
    assert.equal(overall - attempt.time, 15 * 60_000);
    const restoredActive = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
    assert.equal(restoredActive.state.deadline, deadline);
    assert.equal(restoredActive.state.challenge, question.id);
    assert.deepEqual(attempt.send({ type: "choose", challenge: other.id }), []);
    assert.deepEqual(answer(classification), ["stageResolved", "altitudeChanged"]);
    const restoredResult = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
    assert.equal(restoredResult.state.result.entries[0].classification, classification);
    assert.equal(restoredResult.state.altitude, earned);
    assert.deepEqual(answer("impossible"), []);
    assert.deepEqual(attempt.send({ type: "continue" }), ["traversalRequested"]);
    const restoredVisual = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
    assert.equal(restoredVisual.state.request.to, earned);
    const playback = new CompletionCinematic().traversal;
    playback.run(restoredVisual.state.request.from, restoredVisual.state.request.steps);
    playback.advance(1 / 60, defaultTraversal, true);
    assert.equal(playback.getFrame().altitude, earned);
    const ridge = applyRun(attempt.engine, restoredVisual,
      { type: "visualDone", id: restoredVisual.state.request.id }, attempt.time + 100_000).saved.state;
    assert.equal(ridge.phase, "category");
    assert.equal(ridge.stage, "recall");
    assert.equal(ridge.expiresAt, overall);
    assert.equal(ridge.results.length, 1);
    assert.equal(zoneAt(ridge.altitude), zone);
  }
});

test("Base Camp failure and deadline ties are terminal, and overall expiry preserves determined outcomes", () => {
  const access = officialRun("extended");
  assert.equal(access.attempt.state.deadline - access.attempt.time, 40_000);
  assert.equal(access.attempt.state.expiresAt - access.attempt.time, 30 * 60_000);
  assert.deepEqual(access.answer("impossible"), ["stageResolved", "runFailed"]);
  assert.equal(access.attempt.state.phase, "complete");
  assert.equal(access.attempt.state.altitude, 0);
  assert.deepEqual(access.attempt.send({ type: "tick" }, 31 * 60_000), []);
  assert.equal(access.attempt.state.outcome, "failed");
  assert.deepEqual(access.attempt.send({ type: "continue" }), []);

  const standard = officialRun();
  assert.deepEqual(standard.answer("correct", 20_000), ["stageResolved", "runFailed"]);
  assert.equal(standard.attempt.state.results[0].timedOut, true);
  assert.equal(standard.attempt.state.altitude, 0);
  assert.deepEqual(standard.answer("correct"), []);

  const earned = officialRun();
  earned.answer("correct");
  earned.attempt.send({ type: "continue" });
  const transition = earned.attempt.state.request.id;
  const stale = applyRun(earned.attempt.engine, restoreRun(JSON.stringify(earned.attempt.saved.journal), earned.attempt.engine),
    { type: "visualDone", id: transition }, earned.attempt.state.expiresAt);
  assert.equal(stale.saved.state.outcome, "abandoned");
  assert.equal(stale.saved.state.altitude, 800);
  assert.deepEqual(stale.events.map(({ type }) => type), ["runFailed"]);
});
