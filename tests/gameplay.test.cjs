const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);

const { dailyIdentity, normalizeRecallKey, normaliseAnswer, validateMountain } = require("../game/daily.ts");
const { matchRecallAnswers } = require("../game/recall-matching.ts");
const { fixtureMountain, fixtureRules, fixtureValidator } = require("../game/fixture.ts");
const { createRunEngine, initialRun } = require("../game/run.ts");
const { applyRun, emptyRun, readRun, restoreRun, runKey, writeRun } = require("../game/storage.ts");
const { advanceSummitReveal, summitRevealView } = require("../game/summit-reveal.ts");
const { runSummary } = require("../game/run-summary.ts");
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
function openRecall(attempt) {
  openBase(attempt);
  draft(attempt, { kind: "impossible", option: "east" });
  lock(attempt);
  attempt.send({ type: "continue" });
  finishVisual(attempt);
  attempt.send({ type: "choose", challenge: "permits" });
  attempt.send({ type: "tick" }, 3000);
  assert.equal(attempt.state.phase, "active");
  assert.equal(attempt.state.stage, "recall");
}
function openSummit(attempt) {
  openRecall(attempt);
  draft(attempt, { kind: "recall", guesses: ["Pine", "Alder", "Willow", "Rowan", "Birch"] });
  lock(attempt);
  assert.equal(attempt.state.result.passed, true);
  attempt.send({ type: "continue" });
  finishVisual(attempt);
  assert.equal(attempt.state.phase, "summitIntro");
  attempt.send({ type: "beginSummit" });
  attempt.send({ type: "tick" }, 3000);
  assert.equal(attempt.state.phase, "active");
  assert.equal(attempt.state.stage, "finalFive");
  assert.equal(attempt.state.challenge, "summit");
  // Standard fixture Summit window also carries the 10 s of Rope banked by
  // the manual Ridge lock above: 45 s + 10 s.
  assert.equal(attempt.state.deadline - attempt.time, 55_000);
  return attempt.state.deadline - attempt.time;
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

test("Recall exact normalized matching resolves canonical, alias and normalized forms", () => {
  // A normalized key claimed by multiple canonical IDs fails closed even for a
  // raw exact spelling, in either answer order.
  assert.deepEqual(matchRecallAnswers([
    { id: "alias", text: "Other", aliases: ["Pine"] },
    { id: "canonical", text: "Pine", aliases: [] },
  ], ["Pine"]), [{ value: "Pine", classification: "incorrect" }]);
  const colliding = [
    { id: "a", text: "Route 12345", aliases: [] },
    { id: "b", text: "Other", aliases: ["route 12345"] },
  ];
  for (const ordered of [colliding, [...colliding].reverse()]) {
    assert.deepEqual(matchRecallAnswers(ordered, ["Route 12345", "route 12345"]), [
      { value: "Route 12345", classification: "incorrect" },
      { value: "route 12345", classification: "incorrect" },
    ]);
  }
  assert.deepEqual(matchRecallAnswers([
    { id: "alias", text: "Other", aliases: ["Mount Pine"] },
    { id: "normalized", text: "mount  pine!", aliases: [] },
  ], ["Mount Pine"]), [{ value: "Mount Pine", id: "alias", classification: "correct" }]);

  const normalized = matchRecallAnswers([
    { id: "cafe", text: "Café", aliases: [] },
    { id: "pine", text: "Pine", aliases: ["Mount Pine"] },
  ], ["  CAFÉ  ", "mount   PINE", "Pine", "CAFÉ!!", "Cafe", "Píne"]);
  assert.deepEqual(normalized.map((entry) => [entry.id, entry.classification]),
    [["cafe", "correct"], ["pine", "correct"], ["pine", "duplicate"],
      [undefined, "incorrect"], [undefined, "incorrect"], [undefined, "incorrect"]]);
  assert.equal(normalizeRecallKey("  Café — Pine!! "), "café — pine!!");
  assert.equal(normalizeRecallKey("Mountains"), "mountains");
  assert.equal(normalizeRecallKey("The Pine"), "the pine");
  assert.equal(normalizeRecallKey("!!!"), "!!!");
  assert.equal(normalizeRecallKey("Cafe" + String.fromCharCode(0x301)), "café");
  assert.equal(normalizeRecallKey("Route 001"), "route 001");
  assert.equal(normalizeRecallKey("Mount" + String.fromCharCode(9) + "Pine"), "mount pine");
  assert.equal(normalizeRecallKey("Mount" + String.fromCharCode(0x2060) + "Pine"), "");
  assert.equal(normalizeRecallKey("Mount" + String.fromCharCode(0x2800) + "Pine"), "");
  // Neutral draft normalization preserves invalid and fullwidth characters as
  // distinct guesses while still folding case and ASCII whitespace.
  assert.notEqual(normaliseAnswer(String.fromCharCode(0xfeff) + "Pine"), normaliseAnswer("Pine"));
  assert.notEqual(normaliseAnswer(String.fromCharCode(0xa0) + "Pine"), normaliseAnswer("Pine"));
  assert.notEqual(normaliseAnswer("Ｐine"), normaliseAnswer("Pine"));
  assert.equal(normaliseAnswer("  PiNe" + String.fromCharCode(9)), "pine");

  // Owner revision: fuzzy matching is disabled entirely, so deletions and
  // transpositions alike fail unless the exact form is curated.
  const unsafe = matchRecallAnswers([
    { id: "mountain", text: "Mountain", aliases: [] },
  ], ["Mountains", "The Mountain", "Mountan", "Mountian"]);
  assert.deepEqual(unsafe, [
    { value: "Mountains", classification: "incorrect" },
    { value: "The Mountain", classification: "incorrect" },
    { value: "Mountan", classification: "incorrect" },
    { value: "Mountian", classification: "incorrect" },
  ]);
  const explicit = matchRecallAnswers([
    { id: "mountain", text: "Mountain", aliases: ["Mountains", "The Mountain"] },
  ], ["Mountains", "The Mountain"]);
  assert.deepEqual(explicit.map((entry) => [entry.id, entry.classification]),
    [["mountain", "correct"], ["mountain", "duplicate"]]);
});

test("Recall singular and plural variants require explicit aliases in either direction", () => {
  for (const [singular, plural] of [
    ["Woman", "Women"], ["Snowman", "Snowmen"], ["Fisherman", "Fishermen"],
    ["Plateau", "Plateaux"], ["Formula", "Formulae"], ["Passerby", "Passersby"],
  ]) {
    for (const [text, value] of [[singular, plural], [plural, singular]]) {
      const answer = { id: "one", text, aliases: [] };
      assert.deepEqual(matchRecallAnswers([answer], [value]), [{ value, classification: "incorrect" }]);
      assert.deepEqual(matchRecallAnswers([{ ...answer, aliases: [value] }], [value]),
        [{ value, id: answer.id, classification: "correct" }]);
    }
  }
});

test("Recall rejects near-spellings and altered numeric sequences in either answer order", () => {
  const cases = [
    ["Pine", "Pime"], ["Birch", "Bxrch", "Birhc"], ["Juniper", "Junxper", "Juinper"],
    ["Mountain", "Mountan", "Mountian", "Mountaxn", "Mountxxn", "Xountxxn"],
    ["Martial Law", "Marital Law"], ["Horse Trials", "Horse Trails"],
    ["Route 12345", "Route 13245", "Route 012345", "Route 12,345"],
  ];
  const answers = cases.map(([text]) => ({ id: text, text, aliases: [] }));
  const guesses = cases.flat();
  const expected = cases.flatMap(([text, ...misses]) => [
    { value: text, id: text, classification: "correct" },
    ...misses.map((value) => ({ value, classification: "incorrect" })),
  ]);
  for (const ordered of [answers, [...answers].reverse()]) {
    assert.deepEqual(matchRecallAnswers(ordered, guesses), expected);
  }
});

test("Recall matcher rejects ambiguous, incomplete, unrelated and malicious guesses without leaking candidates", () => {
  const answers = [
    { id: "birch", text: "Birch", aliases: [] },
    { id: "burch", text: "Burch", aliases: [] },
    { id: "pine", text: "Pine", aliases: ["Mount Pine"] },
  ];
  const script = "<script>alert(1)</script>";
  const guesses = ["Bxrch", "Birc", "Pin", "", "   ", "!!!", "Granite", script, "x".repeat(5000),
    "Mount", String.fromCharCode(0, 8203) + "!!!", "Pine🔥"];
  const results = matchRecallAnswers(answers, guesses);
  assert.deepEqual(results.map((entry) => [entry.classification, entry.id]), [
    ["incorrect", undefined], ["incorrect", undefined], ["incorrect", undefined],
    ["incorrect", undefined], ["incorrect", undefined], ["incorrect", undefined],
    ["incorrect", undefined], ["incorrect", undefined], ["incorrect", undefined],
    ["incorrect", undefined], ["incorrect", undefined], ["incorrect", undefined],
  ]);
  assert.deepEqual(results.map((entry) => entry.value), guesses);
  assert.deepEqual(results[7], { value: script, classification: "incorrect" });
});

test("Recall rejects invisible or malformed characters at boundaries and between words", () => {
  const answers = [...mountain.stages.recall[0].answers, { id: "film", text: "A Quiet Place", aliases: [] }];
  for (const char of ["\u2060", "\u200d", "\u200c", "\ufeff", "\0", "\u202e", "\ufe0f",
    "\u{e0100}", "\u00a0", "\u180f", "\u034f", "\ud800", String.fromCharCode(0x2800)]) {
    const guesses = [char + "Mount Pine", "Mount Pine" + char, "Mount" + char + "Pine",
      "Mount " + char + "Pine", char + "A Quiet Place", "A" + char + "Quiet Place"];
    for (const ordered of [answers, [...answers].reverse()]) {
      assert.deepEqual(matchRecallAnswers(ordered, guesses),
        guesses.map((value) => ({ value, classification: "incorrect" })));
    }
  }
  for (const value of ["Mount Pine", "Mount\tPine", "  mount   PINE "]) {
    assert.deepEqual(matchRecallAnswers(answers, [value]), [{ value, id: "0", classification: "correct" }]);
  }
});

test("Recall rejects fragments, joined words and transpositions without exposing candidates", () => {
  const answers = ["Birch", "Alder", "Juniper", "Ridge", "Mountain"].map((text) => ({ id: text, text, aliases: [] }));
  answers.push({ id: "pine", text: "Pine", aliases: ["Mount Pine"] });
  const guesses = ["irch", "lder", "uniper", "idge", "ountai", "unt Pine", "Mountan", "Mountian",
    "MountPin", "ountPine", "Moun Pin", "AMount Pine", "AnMount Pine"];
  const waypoints = mountain.stages.recall[1].answers;
  const incomplete = ["MountTar", "MountTarn", "Muont Tarn", "Moun Tar"];
  for (const [accepted, rejected] of [[answers, guesses], [waypoints, incomplete]]) {
    assert.deepEqual(matchRecallAnswers(accepted, rejected),
      rejected.map((value) => ({ value, classification: "incorrect" })));
  }
});

test("Recall exclusions apply across every accepted spelling of a canonical answer", () => {
  const whale = matchRecallAnswers([
    { id: "whale", text: "Gray Whale", aliases: ["Grey Whale"] },
  ], ["Gray Whales", "Gray Whale", "Grey Whale"]);
  assert.deepEqual(whale.map((entry) => [entry.classification, entry.id]), [
    ["incorrect", undefined], ["correct", "whale"], ["duplicate", "whale"],
  ]);
  assert.deepEqual(whale[0], { value: "Gray Whales", classification: "incorrect" });

  const mount = matchRecallAnswers([
    { id: "mount-grey", text: "Mount Grey", aliases: ["Mount Gray"] },
  ], ["Mount Gra", "Mount Gray", "Mount Grey"]);
  assert.deepEqual(mount.map((entry) => [entry.classification, entry.id]), [
    ["incorrect", undefined], ["correct", "mount-grey"], ["duplicate", "mount-grey"],
  ]);
  assert.deepEqual(mount[0], { value: "Mount Gra", classification: "incorrect" });
});

test("Recall typo, plural and ambiguous interactions resolve across the complete set in either answer order", () => {
  const permits = structuredClone(mountain).stages.recall[0].answers;
  // Owner revision: exact matching only, so substitution (Moumt) and
  // transposition (Muont) typos alike fail unless curated.
  assert.deepEqual(matchRecallAnswers(permits, ["Moumt Pine"]),
    [{ value: "Moumt Pine", classification: "incorrect" }]);
  assert.deepEqual(matchRecallAnswers(permits, ["Muont Pine"]),
    [{ value: "Muont Pine", classification: "incorrect" }]);
  assert.deepEqual(matchRecallAnswers(permits, ["Moumt Pines"]),
    [{ value: "Moumt Pines", classification: "incorrect" }]);
  assert.deepEqual(matchRecallAnswers(
    [{ id: "0", text: "Pine", aliases: ["Mount Pine", "Mount Pines"] }], ["Mount Pines"]),
  [{ value: "Mount Pines", id: "0", classification: "correct" }]);

  for (const answers of [permits, [...permits].reverse()]) {
    assert.deepEqual(matchRecallAnswers(answers, ["Moumt Pines"]),
      [{ value: "Moumt Pines", classification: "incorrect" }]);
    assert.deepEqual(matchRecallAnswers(answers, ["MountPines"]),
      [{ value: "MountPines", classification: "incorrect" }]);
    // Owner revision: joined words fail unless the joined form itself is curated.
    assert.deepEqual(matchRecallAnswers(answers, ["MountPine"]),
      [{ value: "MountPine", classification: "incorrect" }]);
    assert.deepEqual(matchRecallAnswers(answers, ["AMount Pine", "AnMount Pine", "Moun Pin"]), [
      { value: "AMount Pine", classification: "incorrect" },
      { value: "AnMount Pine", classification: "incorrect" },
      { value: "Moun Pin", classification: "incorrect" },
    ]);
  }
  const withPlural = permits.map((answer) => answer.id === "0"
    ? { ...answer, aliases: ["Mount Pine", "Mount Pines"] } : answer);
  for (const answers of [withPlural, [...withPlural].reverse()]) {
    assert.deepEqual(matchRecallAnswers(answers, ["Muont Pine", "Muont Pines"]), [
      { value: "Muont Pine", classification: "incorrect" },
      { value: "Muont Pines", classification: "incorrect" },
    ]);
  }

  const eleven = [...permits, { id: "10", text: "Mount Pike", aliases: [] }];
  for (const answers of [eleven, [...eleven].reverse()]) {
    assert.deepEqual(matchRecallAnswers(answers, ["Moumt Pine", "Mount Pines", "Mount Pikes"]), [
      { value: "Moumt Pine", classification: "incorrect" },
      { value: "Mount Pines", classification: "incorrect" },
      { value: "Mount Pikes", classification: "incorrect" },
    ]);
  }

  const mountainAndPine = [
    { id: "mountain", text: "Mountain", aliases: [] },
    { id: "0", text: "Pine", aliases: ["Mount Pine"] },
  ];
  for (const answers of [mountainAndPine, [...mountainAndPine].reverse()]) {
    assert.deepEqual(matchRecallAnswers(answers, ["The Mountain"]),
      [{ value: "The Mountain", classification: "incorrect" }]);
  }

  assert.deepEqual(matchRecallAnswers([{ id: "passerby", text: "Passerby", aliases: [] }], ["Passersby"]),
    [{ value: "Passersby", classification: "incorrect" }]);
  assert.deepEqual(matchRecallAnswers([{ id: "passerby", text: "Passersby", aliases: [] }], ["Passerby"]),
    [{ value: "Passerby", classification: "incorrect" }]);
  assert.deepEqual(matchRecallAnswers([{ id: "passerby", text: "Passerby", aliases: ["Passersby"] }], ["Passersby"]),
    [{ value: "Passersby", id: "passerby", classification: "correct" }]);
  assert.deepEqual(matchRecallAnswers([{ id: "passerby", text: "Passersby", aliases: ["Passerby"] }], ["Passerby"]),
    [{ value: "Passerby", id: "passerby", classification: "correct" }]);
});

test("Recall singular and plural joined forms are protected in both directions", () => {
  // Owner revision: joined words fail unless the joined form itself is curated,
  // superseding the earlier positive controls for MountPines/MountainWomen.
  const pluralAnswers = [
    { id: "pines", text: "Pines", aliases: ["Mount Pines"] },
    { id: "mountain-women", text: "Mountain Women", aliases: [] },
  ];
  for (const answers of [pluralAnswers, [...pluralAnswers].reverse()]) {
    assert.deepEqual(matchRecallAnswers(answers, ["MountPine", "MountainWoman", "MountPines", "MountainWomen",
      "Mount Pines", "Mountain Women"]), [
      { value: "MountPine", classification: "incorrect" },
      { value: "MountainWoman", classification: "incorrect" },
      { value: "MountPines", classification: "incorrect" },
      { value: "MountainWomen", classification: "incorrect" },
      { value: "Mount Pines", id: "pines", classification: "correct" },
      { value: "Mountain Women", id: "mountain-women", classification: "correct" },
    ]);
  }
  const singularAliases = [
    { id: "pines", text: "Pines", aliases: ["Mount Pines", "Mount Pine"] },
    { id: "mountain-women", text: "Mountain Women", aliases: ["Mountain Woman"] },
  ];
  for (const answers of [singularAliases, [...singularAliases].reverse()]) {
    assert.deepEqual(matchRecallAnswers(answers, ["MountPine", "MountainWoman", "Mount Pine", "Mountain Woman"]), [
      { value: "MountPine", classification: "incorrect" },
      { value: "MountainWoman", classification: "incorrect" },
      { value: "Mount Pine", id: "pines", classification: "correct" },
      { value: "Mountain Woman", id: "mountain-women", classification: "correct" },
    ]);
  }
  assert.deepEqual(matchRecallAnswers(
    [{ id: "pines", text: "Pines", aliases: ["MountPine"] }], ["MountPine"]),
  [{ value: "MountPine", id: "pines", classification: "correct" }]);
});

test("Recall article changes are rejected independently of spelling corrections in either answer order", () => {
  const quietAndPine = [
    { id: "quiet", text: "A Quiet Place", aliases: [] },
    { id: "0", text: "Pine", aliases: ["Mount Pine"] },
  ];
  for (const answers of [quietAndPine, [...quietAndPine].reverse()]) {
    // Owner revision: substitution typos (Plaxe), transpositions (Queit) and
    // joined words (QuietPlace) all fail unless curated.
    assert.deepEqual(matchRecallAnswers(answers, ["An Quiet Place", "An Quiet Plaxe", "A Quiet Plaxe", "A Queit Place"]), [
      { value: "An Quiet Place", classification: "incorrect" },
      { value: "An Quiet Plaxe", classification: "incorrect" },
      { value: "A Quiet Plaxe", classification: "incorrect" },
      { value: "A Queit Place", classification: "incorrect" },
    ]);
    assert.deepEqual(matchRecallAnswers(answers, ["An QuietPlace", "An Qui et Place", "A QuietPlace", "A Queit Place"]), [
      { value: "An QuietPlace", classification: "incorrect" },
      { value: "An Qui et Place", classification: "incorrect" },
      { value: "A QuietPlace", classification: "incorrect" },
      { value: "A Queit Place", classification: "incorrect" },
    ]);
    assert.deepEqual(matchRecallAnswers(answers, ["AnQuiet Place", "AQuiet Place"]), [
      { value: "AnQuiet Place", classification: "incorrect" },
      { value: "AQuiet Place", classification: "incorrect" },
    ]);
  }
  assert.deepEqual(matchRecallAnswers(
    [{ id: "quiet", text: "A Quiet Place", aliases: ["An Quiet Place"] }],
    ["An QuietPlace", "An Qui et Place", "An Quiet Place"]), [
    { value: "An QuietPlace", classification: "incorrect" },
    { value: "An Qui et Place", classification: "incorrect" },
    { value: "An Quiet Place", id: "quiet", classification: "correct" },
  ]);
  assert.deepEqual(matchRecallAnswers(
    [{ id: "island", text: "Island", aliases: ["An Island"] }], ["A Island", "A Islend", "An Islend", "An Isalnd"]), [
    { value: "A Island", classification: "incorrect" },
    { value: "A Islend", classification: "incorrect" },
    { value: "An Islend", classification: "incorrect" },
    { value: "An Isalnd", classification: "incorrect" },
  ]);
});

test("Recall matcher rejects whole-token omissions and transpositions alike", () => {
  const answers = [
    { id: "vitamin", text: "Vitamin B Complex", aliases: [] },
    { id: "mountain", text: "Mountain", aliases: [] },
  ];
  for (const ordered of [answers, [...answers].reverse()]) {
    const results = matchRecallAnswers(ordered, ["Vitamin Complex", "Mountian", "Vitamin B Complex"]);
    assert.deepEqual(results.map((entry) => [entry.classification, entry.id]), [
      ["incorrect", undefined], ["incorrect", undefined], ["correct", "vitamin"],
    ]);
    assert.deepEqual(results[0], { value: "Vitamin Complex", classification: "incorrect" });
  }
});

test("Canonical duplicates resolve once in submission order across exact, alias and normalized variants", () => {
  const guesses = ["Mountian", "Mountain", "  MOUNTAIN  ", "Pine", "Mount Pine", "pine"];
  const results = matchRecallAnswers([
    { id: "pine", text: "Pine", aliases: ["Mount Pine"] },
    { id: "mountain", text: "Mountain", aliases: [] },
  ], guesses);
  assert.deepEqual(results.map((entry) => [entry.id, entry.classification]), [
    [undefined, "incorrect"], ["mountain", "correct"], ["mountain", "duplicate"],
    ["pine", "correct"], ["pine", "duplicate"], ["pine", "duplicate"],
  ]);
  assert.deepEqual(results.map((entry) => entry.value), guesses);
});

test("Recall editorial validation rejects empty and normalized cross-answer collisions beyond the first ten answers", () => {
  const collision = structuredClone(mountain);
  collision.stages.recall[0].answers.push(
    { id: "10", text: "Extraone", aliases: [] },
    { id: "11", text: "Extratwo", aliases: ["  PiNe  "] });
  assert.deepEqual(validateMountain(collision), ["permits: invalid answer keys"]);

  const empty = structuredClone(mountain);
  empty.stages.recall[0].answers.push({ id: "10", text: "Extraone", aliases: [String.fromCharCode(0x2060)] });
  assert.deepEqual(validateMountain(empty), ["permits: invalid answer keys"]);

  const braille = structuredClone(mountain);
  braille.stages.recall[0].answers.push({ id: "10", text: String.fromCharCode(0x2800), aliases: [] });
  assert.deepEqual(validateMountain(braille), ["permits: invalid answer keys"]);

  const brailleEmbedded = structuredClone(mountain);
  brailleEmbedded.stages.recall[0].answers[0].aliases.push("Pi" + String.fromCharCode(0x2800) + "ne");
  assert.deepEqual(validateMountain(brailleEmbedded), ["permits: invalid answer keys"]);

  const within = structuredClone(mountain);
  within.stages.recall[0].answers[0].aliases.push(" pine ");
  assert.deepEqual(validateMountain(within), ["permits: invalid answer keys"]);

  const explicit = structuredClone(mountain);
  explicit.stages.recall[0].answers[0].aliases.push("Pinus");
  assert.deepEqual(validateMountain(explicit), []);
});

test("Fixture Recall manual lock, timeout and journal replay use the matcher without double counting", () => {
  const attempt = run();
  openRecall(attempt);
  draft(attempt, { kind: "recall", guesses: ["Granite"] });
  assert.deepEqual(attempt.state.draft.guesses, ["Granite"]);
  assert.equal(attempt.state.phase, "active");
  draft(attempt, { kind: "recall", guesses: ["Birch", "Pine", "Mount Pine", "Granite"] });
  const permits = attempt.state.challenge;
  assert.equal(permits, "permits");
  lock(attempt);
  assert.deepEqual(attempt.state.result.entries.map((entry) => [entry.value, entry.id, entry.classification]), [
    ["Birch", "4", "correct"], ["Pine", "0", "correct"],
    ["Mount Pine", "0", "duplicate"], ["Granite", undefined, "incorrect"],
  ]);
  assert.equal(attempt.state.result.score, 1);
  assert.equal(attempt.state.altitude, 1700);
  assert.equal(attempt.state.results.length, 2);
  const savedBeforeRepeat = attempt.saved;
  const stateBeforeRepeat = attempt.state;
  assert.deepEqual(attempt.send({ type: "lock", challenge: permits }), []);
  assert.equal(attempt.saved, savedBeforeRepeat);
  assert.equal(attempt.state, stateBeforeRepeat);
  assert.equal(attempt.saved.journal.entries.length, savedBeforeRepeat.journal.entries.length);
  assert.equal(attempt.state.results.length, 2);
  assert.equal(attempt.state.altitude, 1700);

  const restored = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.deepEqual(restored.state.result.entries, attempt.state.result.entries);
  assert.equal(restored.state.altitude, 1700);
  assert.equal(restored.state.results.length, 2);
  assert.equal(fixtureRules.version, "fixture-rules-2");
  assert.equal(restoreRun(JSON.stringify({ ...attempt.saved.journal, rules: "fixture-rules-1" }), attempt.engine), undefined);

  const rejectedGuesses = ["MountPin", "Alder", "Willow", "Rowan", "Birch"];
  const curatedGuesses = ["Mount Pine", "Alder", "Willow", "Rowan", "Birch"];
  const scenarios = [
    { guesses: rejectedGuesses, useTimeout: false, passed: false, score: 3, altitude: 2900, rope: 0,
      classifications: ["incorrect", "correct", "correct", "correct", "correct"] },
    { guesses: rejectedGuesses, useTimeout: true, passed: false, score: 3, altitude: 2900, rope: 0,
      classifications: ["incorrect", "correct", "correct", "correct", "correct"] },
    { guesses: curatedGuesses, useTimeout: false, passed: true, score: 5, altitude: 3800, rope: 10,
      classifications: ["correct", "correct", "correct", "correct", "correct"] },
    { guesses: curatedGuesses, useTimeout: true, passed: true, score: 5, altitude: 3800, rope: 0,
      classifications: ["correct", "correct", "correct", "correct", "correct"] },
  ];
  for (const scenario of scenarios) {
    const scenarioAttempt = run();
    openRecall(scenarioAttempt);
    draft(scenarioAttempt, { kind: "recall", guesses: scenario.guesses });
    const challenge = scenarioAttempt.state.challenge;
    assert.equal(challenge, "permits");
    if (scenario.useTimeout) scenarioAttempt.send({ type: "tick" }, 60_000); else lock(scenarioAttempt);
    assert.equal(scenarioAttempt.state.result.timedOut, scenario.useTimeout);
    assert.equal(scenarioAttempt.state.result.passed, scenario.passed);
    assert.equal(scenarioAttempt.state.result.score, scenario.score);
    assert.equal(scenarioAttempt.state.result.ropeSeconds, scenario.rope);
    assert.equal(scenarioAttempt.state.altitude, scenario.altitude);
    assert.equal(scenarioAttempt.state.results.length, 2);
    assert.deepEqual(scenarioAttempt.state.result.entries.map((entry) => entry.classification),
      scenario.classifications);

    const savedBefore = scenarioAttempt.saved;
    const stateBefore = scenarioAttempt.state;
    assert.deepEqual(scenarioAttempt.send({ type: "lock", challenge }), []);
    assert.equal(scenarioAttempt.saved, savedBefore);
    assert.equal(scenarioAttempt.state, stateBefore);
    assert.equal(scenarioAttempt.saved.journal.entries.length, savedBefore.journal.entries.length);
    assert.equal(scenarioAttempt.state.result.passed, scenario.passed);
    assert.equal(scenarioAttempt.state.result.score, scenario.score);
    assert.equal(scenarioAttempt.state.result.ropeSeconds, scenario.rope);
    assert.equal(scenarioAttempt.state.altitude, scenario.altitude);

    const scenarioRestored = restoreRun(JSON.stringify(scenarioAttempt.saved.journal), scenarioAttempt.engine);
    assert.deepEqual(scenarioRestored.state, scenarioAttempt.state);
  }

  // Draft normalization stays neutral and distinct: invisible or fullwidth
  // prefixes are preserved as separate draft guesses and rejected only at lock.
  for (const prefix of [String.fromCharCode(0xfeff), String.fromCharCode(0xa0), "Ｐ"]) {
    const distinctAttempt = run();
    openRecall(distinctAttempt);
    draft(distinctAttempt, { kind: "recall", guesses: [prefix + "Pine", "Pine"] });
    assert.deepEqual(distinctAttempt.state.draft.guesses, [prefix + "Pine", "Pine"]);
    lock(distinctAttempt);
    assert.deepEqual(distinctAttempt.state.result.entries.map((entry) => [entry.value, entry.id, entry.classification]), [
      [prefix + "Pine", undefined, "incorrect"], ["Pine", "0", "correct"],
    ]);
  }
});

test("Summit fixture is a self-contained ten-statement exercise with five preserved true IDs", () => {
  const summit = mountain.stages.finalFive;
  assert.equal(summit.id, "summit");
  assert.equal(summit.statements.length, 10);
  assert.deepEqual(summit.statements.map((statement) => statement.id), [..."ABCDEFGHIJ"]);
  assert.deepEqual(summit.statements.filter((statement) => statement.true).map((statement) => statement.id),
    ["A", "B", "C", "D", "E"]);
  assert.deepEqual(validateMountain(mountain), []);
  // The prompt carries the register evidence itself, in scrambled visit
  // order, instead of naming the true range directly.
  assert.ok(!summit.prompt.includes("A–E") && !summit.prompt.includes("F–J"));
  assert.ok(!summit.prompt.includes("camps A") && !summit.prompt.includes("Camp A is open"));
  for (const { id } of summit.statements) assert.ok(summit.prompt.includes(`Camp ${id} `), `prompt evidences Camp ${id}`);
  assert.equal(new Set(summit.statements.map(item => item.text)).size, 10);
  for (const item of summit.statements) {
    assert.ok(item.text.length > 60 && item.explanation.length > 40, item.id);
    assert.ok(!summit.prompt.includes(item.text), item.id);
    if (!item.true) assert.match(item.explanation, /chained shut|padlocked shut/);
  }
  const first = summit.statements[0];
  assert.match(first.text, /path to the col was clear/);
  assert.doesNotMatch(first.text, /stayed/);
  assert.match(first.explanation, /visitors reported a clear path to the col/);
  assert.match(summit.prompt, /clear path to the col/);
  // No answer-filling Summit controls remain in active play.
  const game = fs.readFileSync(require.resolve("../components/daily-game.tsx"), "utf8");
  assert.ok(!game.includes("Successful Summit sample") && !game.includes("Failed Summit sample"));
  assert.ok(!game.includes("question.statements.filter((s) => s.true)") &&
    !game.includes("question.statements.filter((s) => !s.true)"));
});

test("Summit selection boundaries reject empty lock, unknown, duplicate and over-cap drafts without losing the saved draft", () => {
  const attempt = run();
  const windowMs = openSummit(attempt);
  assert.equal(windowMs, 55_000);
  assert.deepEqual(attempt.state.draft, { kind: "finalFive", statements: [] });

  // Empty manual lock is rejected; the stage stays active and uncommitted.
  const savedBeforeEmpty = attempt.saved;
  assert.deepEqual(lock(attempt), []);
  assert.equal(attempt.saved, savedBeforeEmpty);
  assert.equal(attempt.state.phase, "active");
  assert.equal(attempt.state.results.filter((result) => result.stage === "finalFive").length, 0);

  // A partial selection (including below the cap) is saved in selection order.
  draft(attempt, { kind: "finalFive", statements: ["C", "A"] });
  assert.deepEqual(attempt.state.draft.statements, ["C", "A"]);

  for (const invalid of [
    ["Z"], ["A", "Z"], ["B", "Z"], ["A", "A"], ["A", "B", "C", "D", "E", "F"], [""],
  ]) {
    const before = attempt.saved;
    assert.deepEqual(draft(attempt, { kind: "finalFive", statements: invalid }), []);
    assert.equal(attempt.saved, before);
    assert.deepEqual(attempt.state.draft.statements, ["C", "A"]);
    assert.equal(attempt.state.phase, "active");
  }

  // Deselection and reordering through ordinary drafts still work.
  draft(attempt, { kind: "finalFive", statements: ["C"] });
  assert.deepEqual(attempt.state.draft.statements, ["C"]);
  draft(attempt, { kind: "finalFive", statements: [] });
  assert.deepEqual(lock(attempt), []);
  assert.equal(attempt.state.phase, "active");

  // One selection may lock early.
  draft(attempt, { kind: "finalFive", statements: ["E"] });
  assert.deepEqual(lock(attempt), ["stageResolved"]);
  assert.equal(attempt.state.result.timedOut, false);
  assert.deepEqual(attempt.state.result.entries.map((entry) => [entry.id, entry.classification]),
    [["E", "correct"]]);
  assert.deepEqual(attempt.state.result.submission, { kind: "finalFive", statements: ["E"] });
});

test("deselecting the last Summit choice compacts the journal so refresh, reselection and an empty timeout replay exactly once", () => {
  const attempt = run();
  openSummit(attempt);
  const altitudeBefore = attempt.state.altitude;

  draft(attempt, { kind: "finalFive", statements: ["A"] });
  const restoredSelected = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.notEqual(restoredSelected, undefined);
  assert.deepEqual(restoredSelected.state, attempt.state);

  // Clearing the only selection must not leave an empty first draft in the
  // journal: replaying it would be a no-op entry and restore would fail.
  draft(attempt, { kind: "finalFive", statements: [] });
  assert.deepEqual(attempt.state.draft, { kind: "finalFive", statements: [] });
  assert.equal(attempt.saved.journal.entries.filter(
    (entry) => entry.action.type === "draft" && entry.action.challenge === "summit").length, 0);
  const restoredEmpty = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.notEqual(restoredEmpty, undefined);
  assert.deepEqual(restoredEmpty.state, attempt.state);
  assert.equal(restoredEmpty.state.altitude, altitudeBefore);
  assert.deepEqual(lock(attempt), []);
  assert.equal(attempt.state.phase, "active");

  // Selecting again after a refresh restores to the same draft.
  const reselected = applyRun(attempt.engine, restoredEmpty,
    { type: "draft", challenge: "summit", submission: { kind: "finalFive", statements: ["B", "F"] } }, attempt.time);
  assert.deepEqual(reselected.saved.state.draft, { kind: "finalFive", statements: ["B", "F"] });
  const restoredAgain = restoreRun(JSON.stringify(reselected.saved.journal), attempt.engine);
  assert.notEqual(restoredAgain, undefined);
  assert.deepEqual(restoredAgain.state, reselected.saved.state);

  // The same compaction applies to clearing the only Recall guess.
  const recallAttempt = run();
  openRecall(recallAttempt);
  draft(recallAttempt, { kind: "recall", guesses: ["Pine"] });
  draft(recallAttempt, { kind: "recall", guesses: [] });
  const restoredRecall = restoreRun(JSON.stringify(recallAttempt.saved.journal), recallAttempt.engine);
  assert.notEqual(restoredRecall, undefined);
  assert.deepEqual(restoredRecall.state, recallAttempt.state);

  // Deselecting to zero and then timing out commits the empty selection once.
  const timed = run();
  openSummit(timed);
  const timedAltitude = timed.state.altitude;
  draft(timed, { kind: "finalFive", statements: ["A"] });
  draft(timed, { kind: "finalFive", statements: [] });
  assert.notEqual(restoreRun(JSON.stringify(timed.saved.journal), timed.engine), undefined);
  assert.deepEqual(timed.send({ type: "tick" }, 55_000), ["stageResolved"]);
  assert.equal(timed.state.result.timedOut, true);
  assert.deepEqual(timed.state.result.entries, []);
  assert.deepEqual(timed.state.result.submission, { kind: "finalFive", statements: [] });
  assert.equal(timed.state.altitude, timedAltitude);
  assert.equal(timed.state.results.filter((result) => result.stage === "finalFive").length, 1);
  const timedRestored = restoreRun(JSON.stringify(timed.saved.journal), timed.engine);
  assert.notEqual(timedRestored, undefined);
  assert.deepEqual(timedRestored.state, timed.state);
  assert.deepEqual(timed.send({ type: "tick" }, 1000), []);
  assert.deepEqual(lock(timed), []);
  assert.equal(timed.state.results.filter((result) => result.stage === "finalFive").length, 1);
  assert.equal(timed.state.altitude, timedAltitude);
});

test("clearing a Summit draft bundled with the stage opening preserves the opening transition on replay", () => {
  const attempt = run();
  openRecall(attempt);
  draft(attempt, { kind: "recall", guesses: ["Pine", "Alder", "Willow", "Rowan", "Birch"] });
  lock(attempt);
  attempt.send({ type: "continue" });
  finishVisual(attempt);
  assert.equal(attempt.state.phase, "summitIntro");
  const altitudeBefore = attempt.state.altitude;
  attempt.send({ type: "beginSummit" });
  assert.equal(attempt.state.phase, "countdown");
  const opensAt = attempt.state.opensAt;

  // First draft dispatched exactly at opensAt, with no preceding tick: this
  // single action both emits stageStarted and saves the draft.
  attempt.send({ type: "draft", challenge: "summit", submission: { kind: "finalFive", statements: ["A"] } }, opensAt - attempt.time);
  assert.equal(attempt.state.phase, "active");
  assert.deepEqual(attempt.state.draft, { kind: "finalFive", statements: ["A"] });
  assert.equal(attempt.state.deadline, opensAt + 55_000);
  const restoredBundled = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.notEqual(restoredBundled, undefined);
  assert.deepEqual(restoredBundled.state, attempt.state);

  // Clearing it must keep the stage-opening transition in the journal so
  // replay still reaches the same active empty draft with the same deadline.
  attempt.send({ type: "draft", challenge: "summit", submission: { kind: "finalFive", statements: [] } }, 100);
  assert.equal(attempt.state.phase, "active");
  assert.deepEqual(attempt.state.draft, { kind: "finalFive", statements: [] });
  assert.ok(attempt.saved.journal.entries.some((entry) => entry.at === opensAt && entry.action.type === "tick"),
    "journal keeps an opening entry at opensAt");
  assert.equal(attempt.saved.journal.entries.filter(
    (entry) => entry.action.type === "draft" && entry.action.challenge === "summit").length, 0);
  const restored = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.notEqual(restored, undefined);
  assert.deepEqual(restored.state, attempt.state);
  assert.equal(restored.state.phase, "active");
  assert.equal(restored.state.deadline, attempt.state.deadline);
  assert.equal(restored.state.altitude, altitudeBefore);

  // Reselection after the clear restores identically, and clearing again
  // followed by the deadline commits the empty selection exactly once.
  draft(attempt, { kind: "finalFive", statements: ["B"] });
  const restoredReselected = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.notEqual(restoredReselected, undefined);
  assert.deepEqual(restoredReselected.state, attempt.state);
  draft(attempt, { kind: "finalFive", statements: [] });
  const restoredCleared = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.notEqual(restoredCleared, undefined);
  assert.deepEqual(restoredCleared.state, attempt.state);
  assert.equal(restoredCleared.state.deadline, attempt.state.deadline);
  assert.deepEqual(attempt.send({ type: "tick" }, attempt.state.deadline - attempt.time), ["stageResolved"]);
  assert.equal(attempt.state.result.timedOut, true);
  assert.deepEqual(attempt.state.result.entries, []);
  assert.deepEqual(attempt.state.result.submission, { kind: "finalFive", statements: [] });
  assert.equal(attempt.state.altitude, altitudeBefore);
  assert.equal(attempt.state.results.filter((result) => result.stage === "finalFive").length, 1);
  const timedRestored = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.deepEqual(timedRestored.state, attempt.state);
  assert.deepEqual(attempt.send({ type: "tick" }, 1000), []);
  assert.deepEqual(lock(attempt), []);
  assert.equal(attempt.state.results.filter((result) => result.stage === "finalFive").length, 1);
  assert.equal(attempt.state.altitude, altitudeBefore);
});

test("Summit manual lock commits once in submission order and journal replay restores the same immutable result", () => {
  const attempt = run();
  openSummit(attempt);
  draft(attempt, { kind: "finalFive", statements: ["E", "B", "F"] });
  const altitudeBefore = attempt.state.altitude;
  assert.deepEqual(lock(attempt), ["stageResolved"]);
  assert.equal(attempt.state.phase, "resolved");
  assert.deepEqual(attempt.state.result.entries.map((entry) => entry.id), ["E", "B", "F"]);
  assert.deepEqual(attempt.state.result.entries.map((entry) => entry.classification), ["correct", "correct", "incorrect"]);
  assert.equal(attempt.state.result.score, 1);
  assert.equal(attempt.state.result.passed, false);
  assert.equal(attempt.state.altitude, altitudeBefore);
  assert.equal(attempt.state.results.filter((result) => result.stage === "finalFive").length, 1);

  // Repeated lock, draft and tick cannot reopen input or recommit scoring.
  const saved = attempt.saved, state = attempt.state;
  assert.deepEqual(lock(attempt), []);
  assert.deepEqual(draft(attempt, { kind: "finalFive", statements: ["A", "B", "C", "D", "E"] }), []);
  assert.deepEqual(attempt.send({ type: "tick" }, 1000), []);
  assert.equal(attempt.saved, saved);
  assert.equal(attempt.state, state);
  assert.equal(attempt.state.altitude, altitudeBefore);

  const restored = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.equal(restored.state.phase, "resolved");
  assert.deepEqual(restored.state.result, attempt.state.result);
  assert.deepEqual(restored.state.result.entries, attempt.state.result.entries);
  assert.equal(restored.state.altitude, altitudeBefore);
  assert.equal(restored.state.results.length, attempt.state.results.length);
  const relock = applyRun(attempt.engine, restored, { type: "lock", challenge: "summit" }, attempt.time);
  assert.deepEqual(relock.events, []);
  assert.equal(relock.saved, restored);

  // A failing Summit requests no success cinematic on Continue, exactly once.
  assert.deepEqual(attempt.send({ type: "continue" }), ["runFailed"]);
  assert.equal(attempt.state.phase, "complete");
  assert.equal(attempt.state.outcome, "failed");
  assert.deepEqual(attempt.send({ type: "continue" }), []);
  assert.deepEqual(attempt.send({ type: "visualDone", id: "summit/reveal" }), []);
  assert.equal(attempt.state.outcome, "failed");
});

test("Summit timeout commits the saved selection exactly once, including an empty selection and a late lock race", () => {
  // Saved partial selection wins on timeout.
  const timed = run();
  openSummit(timed);
  draft(timed, { kind: "finalFive", statements: ["F", "A"] });
  assert.deepEqual(timed.send({ type: "tick" }, 55_000), ["stageResolved"]);
  assert.equal(timed.state.result.timedOut, true);
  assert.deepEqual(timed.state.result.entries.map((entry) => entry.id), ["F", "A"]);
  assert.deepEqual(timed.state.result.entries.map((entry) => entry.classification), ["incorrect", "correct"]);
  assert.equal(timed.state.result.score, 0);
  assert.equal(timed.state.results.filter((result) => result.stage === "finalFive").length, 1);
  const timedSaved = timed.saved;
  assert.deepEqual(timed.send({ type: "tick" }, 5000), []);
  assert.deepEqual(lock(timed), []);
  assert.equal(timed.saved, timedSaved);
  const timedRestored = restoreRun(JSON.stringify(timed.saved.journal), timed.engine);
  assert.deepEqual(timedRestored.state.result, timed.state.result);
  assert.equal(timedRestored.state.result.timedOut, true);

  // Empty timeout commits an empty selection immediately and survives replay.
  const empty = run();
  openSummit(empty);
  assert.deepEqual(empty.send({ type: "tick" }, 55_000), ["stageResolved"]);
  assert.equal(empty.state.result.timedOut, true);
  assert.deepEqual(empty.state.result.entries, []);
  assert.deepEqual(empty.state.result.submission, { kind: "finalFive", statements: [] });
  assert.equal(empty.state.result.score, 0);
  assert.equal(empty.state.result.passed, false);
  assert.deepEqual(lock(empty), []);
  assert.equal(empty.state.results.filter((result) => result.stage === "finalFive").length, 1);
  const emptyRestored = restoreRun(JSON.stringify(empty.saved.journal), empty.engine);
  assert.deepEqual(emptyRestored.state.result, empty.state.result);
  assert.deepEqual(empty.send({ type: "continue" }), ["runFailed"]);
  assert.deepEqual(empty.send({ type: "continue" }), []);
  assert.equal(empty.state.outcome, "failed");

  // A lock arriving at the deadline is reconciled as the single timeout commit.
  const late = run();
  openSummit(late);
  draft(late, { kind: "finalFive", statements: ["A"] });
  assert.deepEqual(lock(late, 55_000), ["stageResolved"]);
  assert.equal(late.state.result.timedOut, true);
  assert.deepEqual(late.state.result.entries.map((entry) => entry.id), ["A"]);
  assert.equal(late.state.results.filter((result) => result.stage === "finalFive").length, 1);
  assert.deepEqual(lock(late), []);
  assert.equal(late.state.results.filter((result) => result.stage === "finalFive").length, 1);
});

test("Summit reveal steps clamp at the final entry and a separate summary", () => {
  for (const ids of [[], ["E"], ["E", "B", "F"]]) {
    const attempt = run();
    openSummit(attempt);
    if (ids.length) {
      draft(attempt, { kind: "finalFive", statements: ids });
      lock(attempt);
    } else attempt.send({ type: "tick" }, 55_000);
    const { result } = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine).state;
    const end = ids.length ? ids.length + 1 : 0;
    for (let step = 0; step <= end; step++) {
      const view = summitRevealView(result, step);
      assert.deepEqual(view.visible.map(entry => entry.id), ids.slice(0, step));
      assert.equal(view.revealed, Math.min(step, ids.length));
      assert.equal(view.total, ids.length);
      assert.equal(view.summary, step === end);
      assert.equal(view.allRevealed, ids.length > 0 && step >= ids.length);
      assert.equal(advanceSummitReveal(step, ids.length), Math.min(step + 1, end));
    }
    assert.deepEqual(summitRevealView(result, -1), summitRevealView(result, 0));
    assert.deepEqual(summitRevealView(result, 99), summitRevealView(result, end));
    assert.equal(advanceSummitReveal(99, ids.length), end);
    assert.deepEqual(result.entries.map(entry => entry.id), ids);
  }
  assert.equal(advanceSummitReveal(-2, 3), 1);
  assert.equal(advanceSummitReveal(1.9, 3), 2);
});

test("SummitResult component reveals each entry through its actual buttons before showing the summary", () => {
  // Keep the controlled hook and unused scene dependencies local to this component.
  const { Module } = require("node:module");
  const file = require.resolve("../components/daily-game.tsx");
  const panel = new Module(file, module);
  const localRequire = Module.createRequire(file);
  const hook = { value: 0, initialized: false };
  const controlledUseState = (initial) => {
    if (!hook.initialized) { hook.value = initial; hook.initialized = true; }
    return [hook.value, (next) => { hook.value = typeof next === "function" ? next(hook.value) : next; }];
  };
  panel.require = (name) => {
    if (name === "react") return { ...localRequire(name), useState: controlledUseState };
    if (["./stage-timer", "./daily-mountain-scene", "./use-daily-run", "./daily-shell", "./base-camp-game"].includes(name)) return {};
    return localRequire(name);
  };
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, file);
  const { SummitResult } = panel.exports;
  assert.equal(typeof SummitResult, "function");

  const expand = (node) => {
    if (node === null || node === undefined || typeof node === "boolean") return null;
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === "function") return expand(node.type(node.props));
    return { type: node.type, props: { ...node.props, children: expand(node.props?.children) } };
  };
  const collectText = (node, out = []) => {
    if (node === null || node === undefined) return out;
    if (typeof node === "string") { out.push(node); return out; }
    if (Array.isArray(node)) { node.forEach((child) => collectText(child, out)); return out; }
    collectText(node.props.children, out);
    return out;
  };
  const normalized = (node) => collectText(node).join(" ").replace(/\s+/g, " ").trim();
  const collectButtons = (node, out = []) => {
    if (node === null || node === undefined || typeof node === "string") return out;
    if (Array.isArray(node)) { node.forEach((child) => collectButtons(child, out)); return out; }
    if (node.type === "button") out.push(node);
    collectButtons(node.props.children, out);
    return out;
  };
  const collectLive = (node, out = []) => {
    if (node === null || node === undefined || typeof node === "string") return out;
    if (Array.isArray(node)) { node.forEach((child) => collectLive(child, out)); return out; }
    if (node.props?.role === "status" || node.props?.["aria-live"] !== undefined) { out.push(node); return out; }
    collectLive(node.props.children, out);
    return out;
  };
  function renderSession(result, question) {
    hook.value = 0;
    hook.initialized = false;
    const continueCalls = [];
    const frames = [];
    for (let guard = 0; guard < 10; guard += 1) {
      const tree = expand(SummitResult({ result, question, onContinue: () => continueCalls.push(1) }));
      const frame = {
        text: normalized(tree),
        live: collectLive(tree).map((region) => collectText(region).join("").replace(/\s+/g, " ").trim()),
        buttons: collectButtons(tree).map((button) => ({ text: normalized(button), onClick: button.props.onClick })),
      };
      frames.push(frame);
      if (frame.text.includes("Truth key")) break;
      const advance = frame.buttons.find((button) => button.text === "Reveal next statement" || button.text === "Show result");
      assert.notEqual(advance, undefined, `expected a reveal control, saw only: ${frame.buttons.map((b) => b.text).join(", ")}`);
      advance.onClick();
    }
    return { frames, continueCalls };
  }
  const assertNoSummary = (frame) => {
    assert.ok(!frame.text.includes("Stage cleared."), frame.text);
    assert.ok(!frame.text.includes("ended the climb"), frame.text);
    assert.ok(!frame.text.includes("Net score"), frame.text);
    assert.ok(!frame.text.includes("Truth key"), frame.text);
    assert.ok(!frame.buttons.some((button) => button.text === "Continue"), frame.text);
  };
  const question = mountain.stages.finalFive;
  const statementText = (id) => question.statements.find((statement) => statement.id === id).text;
  const statementExplanation = (id) => question.statements.find((statement) => statement.id === id).explanation;

  // Single selection: E is revealed individually first; the summary (with
  // Continue) appears only after a separate Show result click.
  const single = run();
  openSummit(single);
  draft(single, { kind: "finalFive", statements: ["E"] });
  lock(single);
  const singleSession = renderSession(single.state.result, question);
  assert.equal(singleSession.frames.length, 3);
  assert.deepEqual(singleSession.frames.map((frame) => frame.buttons.map((button) => button.text)),
    [["Reveal next statement"], ["Show result"], ["Continue"]]);
  assert.ok(singleSession.frames[0].text.includes("0 of 1 revealed"));
  assert.ok(!singleSession.frames[0].text.includes(statementText("E")));
  assert.ok(singleSession.frames[1].text.includes("1 of 1 revealed"));
  assert.ok(singleSession.frames[1].text.includes(statementText("E")));
  assert.ok(singleSession.frames[1].text.includes("Correct"));
  assert.ok(singleSession.frames[1].text.includes(statementExplanation("E")));
  // One live region only: progress, then the newly revealed correct entry,
  // then the failed qualification and net at the summary.
  singleSession.frames.forEach((frame) => assert.equal(frame.live.length, 1));
  assert.deepEqual(singleSession.frames.map((frame) => frame.live[0]), [
    "0 of 1 revealed",
    `1 of 1 revealed: ${statementText("E")} Correct`,
    "This stage ended the climb. Net score 1.",
  ]);
  singleSession.frames.slice(0, 2).forEach(assertNoSummary);
  const singleSummary = singleSession.frames[2].text;
  assert.ok(singleSummary.includes("ended the climb"));
  assert.ok(singleSummary.includes("Earned altitude"));
  assert.ok(singleSummary.includes("Net score 1"));
  assert.ok(singleSummary.includes("Truth key"));
  assert.ok(singleSummary.includes(statementText("F")) && singleSummary.includes("False"));
  singleSession.frames[2].buttons[0].onClick();
  assert.equal(singleSession.continueCalls.length, 1);

  // Multiple selections: F, the last entry, is revealed individually with a
  // Show result control and no summary content on that frame.
  const multiple = run();
  openSummit(multiple);
  draft(multiple, { kind: "finalFive", statements: ["E", "B", "F"] });
  lock(multiple);
  const multipleSession = renderSession(multiple.state.result, question);
  assert.equal(multipleSession.frames.length, 5);
  assert.deepEqual(multipleSession.frames.map((frame) => frame.buttons.map((button) => button.text)),
    [["Reveal next statement"], ["Reveal next statement"], ["Reveal next statement"], ["Show result"], ["Continue"]]);
  assert.ok(multipleSession.frames[0].text.includes("0 of 3 revealed"));
  assert.ok(multipleSession.frames[1].text.includes(statementText("E")));
  assert.ok(!multipleSession.frames[1].text.includes(statementText("B")));
  assert.ok(multipleSession.frames[2].text.includes(statementText("B")));
  assert.ok(!multipleSession.frames[2].text.includes(statementText("F")));
  assert.ok(multipleSession.frames[3].text.includes("3 of 3 revealed"));
  assert.ok(multipleSession.frames[3].text.includes(statementText("F")));
  assert.ok(multipleSession.frames[3].text.includes("Incorrect"));
  assert.ok(multipleSession.frames[3].text.includes(statementExplanation("F")));
  // Each live announcement names only the newest entry (correct, correct,
  // then the separate last incorrect reveal); qualification and net are
  // announced only in the summary frame, never as a repeated list.
  multipleSession.frames.forEach((frame) => assert.equal(frame.live.length, 1));
  assert.deepEqual(multipleSession.frames.map((frame) => frame.live[0]), [
    "0 of 3 revealed",
    `1 of 3 revealed: ${statementText("E")} Correct`,
    `2 of 3 revealed: ${statementText("B")} Correct`,
    `3 of 3 revealed: ${statementText("F")} Incorrect`,
    "This stage ended the climb. Net score 1.",
  ]);
  multipleSession.frames.slice(0, 4).forEach(assertNoSummary);
  assert.ok(multipleSession.frames[4].text.includes("Net score 1"));
  assert.ok(multipleSession.frames[4].text.includes("Truth key"));
  multipleSession.frames[4].buttons[0].onClick();
  assert.equal(multipleSession.continueCalls.length, 1);

  // Successful summary: no qualification or net is announced while entries
  // reveal; the summary frame announces Stage cleared with the perfect net.
  const successful = run();
  openSummit(successful);
  draft(successful, { kind: "finalFive", statements: ["A", "B", "C", "D", "E"] });
  lock(successful);
  assert.equal(successful.state.result.passed, true);
  const successfulSession = renderSession(successful.state.result, question);
  assert.equal(successfulSession.frames.length, 7);
  successfulSession.frames.forEach((frame) => assert.equal(frame.live.length, 1));
  assert.deepEqual(successfulSession.frames.map((frame) => frame.live[0]), [
    "0 of 5 revealed",
    `1 of 5 revealed: ${statementText("A")} Correct`,
    `2 of 5 revealed: ${statementText("B")} Correct`,
    `3 of 5 revealed: ${statementText("C")} Correct`,
    `4 of 5 revealed: ${statementText("D")} Correct`,
    `5 of 5 revealed: ${statementText("E")} Correct`,
    "Stage cleared. Net score 5.",
  ]);
  successfulSession.frames.slice(0, 6).forEach(assertNoSummary);
  assert.deepEqual(successfulSession.frames.at(-2).buttons.map((button) => button.text), ["Show result"]);
  assert.deepEqual(successfulSession.frames.at(-1).buttons.map((button) => button.text), ["Continue"]);
  assert.ok(successfulSession.frames.at(-1).text.includes("Stage cleared."));
  assert.ok(successfulSession.frames.at(-1).text.includes("Net score 5"));
  successfulSession.frames.at(-1).buttons[0].onClick();
  assert.equal(successfulSession.continueCalls.length, 1);

  // Restart from a journal-restored locked result replays the same frames.
  const restored = restoreRun(JSON.stringify(multiple.saved.journal), multiple.engine);
  const restarted = renderSession(restored.state.result, question);
  assert.deepEqual(restarted.frames.map((frame) => frame.buttons.map((button) => button.text)),
    multipleSession.frames.map((frame) => frame.buttons.map((button) => button.text)));
  assert.ok(!restarted.frames[0].text.includes(statementText("E")));
  assert.ok(restarted.frames[3].text.includes(statementExplanation("F")));
  assertNoSummary(restarted.frames[3]);
  restarted.frames.forEach((frame) => assert.equal(frame.live.length, 1));
  assert.deepEqual(restarted.frames.map((frame) => frame.live[0]),
    multipleSession.frames.map((frame) => frame.live[0]));
  assert.equal(restarted.frames[0].live[0], "0 of 3 revealed");
  assert.equal(restarted.frames[3].live[0], `3 of 3 revealed: ${statementText("F")} Incorrect`);
  assert.equal(restarted.frames[4].live[0], "This stage ended the climb. Net score 1.");

  // Empty timeout: the very first frame is already the summary.
  const empty = run();
  openSummit(empty);
  empty.send({ type: "tick" }, 55_000);
  assert.deepEqual(empty.state.result.entries, []);
  const emptySession = renderSession(empty.state.result, question);
  assert.equal(emptySession.frames.length, 1);
  assert.deepEqual(emptySession.frames[0].buttons.map((button) => button.text), ["Continue"]);
  assert.ok(emptySession.frames[0].text.includes("Time expired."));
  assert.ok(emptySession.frames[0].text.includes("Net score 0"));
  assert.ok(emptySession.frames[0].text.includes("Truth key"));
  // The immediate summary still carries its live announcement.
  assert.deepEqual(emptySession.frames[0].live, ["Time expired. This stage ended the climb. Net score 0."]);
  emptySession.frames[0].buttons[0].onClick();
  assert.equal(emptySession.continueCalls.length, 1);
});

test("successful Summit completion requests the reveal cinematic exactly once and repeated completion is idempotent", () => {
  const attempt = run();
  openSummit(attempt);
  draft(attempt, { kind: "finalFive", statements: ["A", "B", "C", "D", "E"] });
  const altitudeBefore = attempt.state.altitude;
  assert.deepEqual(lock(attempt), ["stageResolved"]);
  assert.equal(attempt.state.result.passed, true);
  assert.equal(attempt.state.result.score, 5);
  assert.equal(attempt.state.altitude, altitudeBefore);

  assert.deepEqual(attempt.send({ type: "continue" }), ["revealRequested"]);
  assert.equal(attempt.state.phase, "visual");
  assert.equal(attempt.state.request.kind, "reveal");
  const requestId = attempt.state.request.id;
  assert.deepEqual(attempt.send({ type: "continue" }), []);
  assert.deepEqual(lock(attempt), []);

  assert.deepEqual(finishVisual(attempt), ["revealCompleted", "runSucceeded"]);
  assert.equal(attempt.state.phase, "complete");
  assert.equal(attempt.state.outcome, "succeeded");
  assert.equal(attempt.state.altitude, altitudeBefore);
  assert.equal(attempt.state.results.filter((result) => result.stage === "finalFive").length, 1);

  assert.deepEqual(attempt.send({ type: "visualDone", id: requestId }), []);
  assert.deepEqual(attempt.send({ type: "continue" }), []);
  assert.deepEqual(attempt.send({ type: "tick" }, 1000), []);
  assert.equal(attempt.state.outcome, "succeeded");
  assert.equal(attempt.state.altitude, altitudeBefore);

  const restored = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.deepEqual(restored.state, attempt.state);
  assert.equal(restored.state.outcome, "succeeded");
});

// --- Task 008: terminal three-stage fixture recap ---

let FixtureRecap;
function loadFixtureRecap() {
  if (FixtureRecap) return FixtureRecap;
  const { Module } = require("node:module");
  const file = require.resolve("../components/daily-game.tsx");
  const panel = new Module(file, module);
  const localRequire = Module.createRequire(file);
  panel.require = (name) =>
    ["./stage-timer", "./daily-mountain-scene", "./use-daily-run", "./daily-shell", "./base-camp-game"].includes(name)
      ? {} : localRequire(name);
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, file);
  FixtureRecap = panel.exports.FixtureRecap;
  assert.equal(typeof FixtureRecap, "function");
  return FixtureRecap;
}
function expandRecap(node) {
  if (node === null || node === undefined || typeof node === "boolean") return null;
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(expandRecap);
  if (typeof node.type === "function") return expandRecap(node.type(node.props));
  return { type: node.type, props: { ...node.props, children: expandRecap(node.props?.children) } };
}
function collectRecapText(node, out = []) {
  if (node === null || node === undefined) return out;
  if (typeof node === "string") { out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach((child) => collectRecapText(child, out)); return out; }
  collectRecapText(node.props.children, out);
  return out;
}
function collectRecapRows(node, out = []) {
  if (node === null || node === undefined || typeof node === "string") return out;
  if (Array.isArray(node)) { node.forEach((child) => collectRecapRows(child, out)); return out; }
  if (node.type === "li") out.push(collectRecapText(node).join(" ").replace(/\s+/g, " ").trim());
  collectRecapRows(node.props.children, out);
  return out;
}
function renderRecap(state) {
  const tree = expandRecap(loadFixtureRecap()({ state }));
  return {
    rows: collectRecapRows(tree),
    text: collectRecapText(tree).join(" ").replace(/\s+/g, " ").trim(),
  };
}
function assertRecapUnavailable(state) {
  assert.equal(runSummary(state), null);
  assert.deepEqual(renderRecap(state), { rows: [], text: "" });
}
function assertTerminalRecap(attempt, expected) {
  assert.equal(attempt.state.phase, "complete");
  const summary = runSummary(attempt.state);
  assert.notEqual(summary, null);
  assert.equal(summary.outcome, expected.outcome);
  assert.equal(summary.altitude, expected.altitude);
  assert.equal(attempt.state.altitude, expected.altitude);
  assert.deepEqual(summary.rows.map((row) => [row.stage, row.label, row.status, row.score, row.timedOut, row.ropeSeconds]),
    expected.rows);
  for (const row of summary.rows) {
    if (row.status === "passed" || row.status === "failed") {
      assert.notEqual(row.result, null);
      assert.equal(row.result.stage, row.stage);
      assert.equal(row.result.passed, row.status === "passed");
      assert.equal(row.result.score, row.score);
      assert.equal(row.result.timedOut, row.timedOut);
    } else {
      assert.equal(row.result, null);
      assert.equal(row.score, null);
      assert.equal(row.timedOut, false);
      assert.equal(row.ropeSeconds, 0);
    }
  }
  const rendered = renderRecap(attempt.state);
  assert.equal(rendered.rows.length, 3);
  assert.ok(rendered.rows[0].startsWith("Base Camp "), rendered.rows[0]);
  assert.ok(rendered.rows[1].startsWith("Ridge "), rendered.rows[1]);
  assert.ok(rendered.rows[2].startsWith("Summit "), rendered.rows[2]);

  // Reloading the completed journal reproduces the identical recap.
  const restored = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.notEqual(restored, undefined);
  assert.deepEqual(restored.state, attempt.state);
  assert.deepEqual(runSummary(restored.state), summary);
  assert.deepEqual(renderRecap(restored.state), rendered);
  return summary;
}
function startFixtureBase(attempt, baseId) {
  attempt.send({ type: "start", mode: "standard" });
  attempt.send({ type: "choose", challenge: baseId });
  attempt.send({ type: "tick" }, 3000);
  assert.equal(attempt.state.phase, "active");
  assert.equal(attempt.state.stage, "impossible");
  assert.equal(attempt.state.challenge, baseId);
}
function correctFixtureOption(challengeId) {
  return mountain.stages.impossible.find((q) => q.id === challengeId)
    .options.find((option) => option.classification === "correct").id;
}
function passFixtureBase(attempt, baseId) {
  startFixtureBase(attempt, baseId);
  draft(attempt, { kind: "impossible", option: correctFixtureOption(baseId) });
  assertRecapUnavailable(attempt.state);
  lock(attempt);
  assert.equal(attempt.state.result.passed, true);
  attempt.send({ type: "continue" });
  assert.equal(attempt.state.phase, "visual");
  assertRecapUnavailable(attempt.state);
  finishVisual(attempt);
  assert.equal(attempt.state.phase, "category");
  assert.equal(attempt.state.stage, "recall");
}
function passFixtureRidge(attempt, ridgeId) {
  attempt.send({ type: "choose", challenge: ridgeId });
  attempt.send({ type: "tick" }, 3000);
  assert.equal(attempt.state.phase, "active");
  assert.equal(attempt.state.stage, "recall");
  assert.equal(attempt.state.challenge, ridgeId);
  const question = mountain.stages.recall.find((item) => item.id === ridgeId);
  draft(attempt, { kind: "recall", guesses: question.answers.slice(0, 5).map((a) => a.text) });
  assertRecapUnavailable(attempt.state);
  lock(attempt);
  assert.equal(attempt.state.result.passed, true);
  assert.equal(attempt.state.result.ropeSeconds, 10);
  attempt.send({ type: "continue" });
  assert.equal(attempt.state.phase, "visual");
  assertRecapUnavailable(attempt.state);
  finishVisual(attempt);
  assert.equal(attempt.state.phase, "summitIntro");
}
function finishFixtureSummit(attempt, statements, { timeout = false } = {}) {
  assert.equal(attempt.state.phase, "summitIntro");
  attempt.send({ type: "beginSummit" });
  attempt.send({ type: "tick" }, 3000);
  assert.equal(attempt.state.phase, "active");
  assert.equal(attempt.state.stage, "finalFive");
  assert.equal(attempt.state.deadline - attempt.time, 55_000);
  if (statements.length) draft(attempt, { kind: "finalFive", statements });
  assertRecapUnavailable(attempt.state);
  if (timeout) attempt.send({ type: "tick" }, 55_000); else lock(attempt);
  assert.equal(attempt.state.phase, "resolved");
  // Delayed Summit reveal boundary: no recap until Continue and the reveal finish.
  assertRecapUnavailable(attempt.state);
  const passed = attempt.state.result.passed;
  attempt.send({ type: "continue" });
  if (passed) {
    assert.equal(attempt.state.phase, "visual");
    assert.equal(attempt.state.request.kind, "reveal");
    assertRecapUnavailable(attempt.state);
    finishVisual(attempt);
  }
  assert.equal(attempt.state.phase, "complete");
}

test("terminal recap covers all four fixture Base Camp and Ridge combinations through Summit success", () => {
  // The recap is wired only into the fixture completion branch.
  const game = fs.readFileSync(require.resolve("../components/daily-game.tsx"), "utf8");
  const completeBranch = game.indexOf('else if (state.phase === "complete") panel');
  assert.notEqual(completeBranch, -1);
  assert.ok(game.indexOf("{fixture && <FixtureRecap state={state} />}", completeBranch) > completeBranch);

  for (const baseId of ["trail", "weather"]) {
    for (const ridgeId of ["permits", "waypoints"]) {
      const attempt = run();
      passFixtureBase(attempt, baseId);
      passFixtureRidge(attempt, ridgeId);
      finishFixtureSummit(attempt, ["A", "B", "C", "D", "E"]);
      const summary = assertTerminalRecap(attempt, {
        outcome: "succeeded", altitude: 3800,
        rows: [
          ["impossible", "Base Camp", "passed", 1, false, 0],
          ["recall", "Ridge", "passed", 5, false, 10],
          ["finalFive", "Summit", "passed", 5, false, 0],
        ],
      });
      const rendered = renderRecap(attempt.state);
      assert.ok(rendered.rows[0].includes("Stage cleared.") && rendered.rows[0].includes("Score 1."), rendered.rows[0]);
      assert.ok(rendered.rows[1].includes("Score 5.") && rendered.rows[1].includes("10 s of Rope banked."), rendered.rows[1]);
      assert.ok(rendered.rows[2].includes("Score 5.") && !rendered.rows[2].includes("Rope"), rendered.rows[2]);
      assert.ok(rendered.text.indexOf("Base Camp") < rendered.text.indexOf("Ridge") &&
        rendered.text.indexOf("Ridge") < rendered.text.indexOf("Summit"), rendered.text);

      // Repeated completion actions cannot change the terminal recap.
      const before = attempt.state;
      assert.deepEqual(attempt.send({ type: "continue" }), []);
      assert.deepEqual(attempt.send({ type: "tick" }, 1000), []);
      assert.deepEqual(attempt.send({ type: "visualDone", id: "repeated-completion" }), []);
      assert.deepEqual(attempt.send({ type: "lock", challenge: "summit" }), []);
      assert.equal(attempt.state, before);
      assert.deepEqual(runSummary(attempt.state), summary);
    }
  }
});

test("terminal recap labels early failures and recorded timeouts without inventing later stages", () => {
  // Impossible Base Camp answer: Ridge and Summit were never reached.
  const baseFail = run();
  startFixtureBase(baseFail, "trail");
  draft(baseFail, { kind: "impossible", option: "up" });
  lock(baseFail);
  assert.equal(baseFail.state.result.passed, false);
  assert.deepEqual(baseFail.send({ type: "continue" }), ["runFailed"]);
  assertTerminalRecap(baseFail, {
    outcome: "failed", altitude: 0,
    rows: [
      ["impossible", "Base Camp", "failed", 0, false, 0],
      ["recall", "Ridge", "notReached", null, false, 0],
      ["finalFive", "Summit", "notReached", null, false, 0],
    ],
  });
  let rendered = renderRecap(baseFail.state);
  assert.ok(rendered.rows[0].includes("This stage ended the climb."));
  assert.ok(rendered.rows[1].includes("Not reached.") && rendered.rows[2].includes("Not reached."));
  assert.ok(!rendered.text.includes("Unresolved") && !rendered.text.includes("Rope"));

  // Base Camp timeout is a recorded, timed-out failure.
  const baseTimeout = run();
  startFixtureBase(baseTimeout, "weather");
  draft(baseTimeout, { kind: "impossible", option: correctFixtureOption("weather") });
  assert.deepEqual(lock(baseTimeout, 120_000), ["stageResolved"]);
  assert.equal(baseTimeout.state.result.timedOut, true);
  assert.equal(baseTimeout.state.result.passed, false);
  assert.deepEqual(baseTimeout.send({ type: "continue" }), ["runFailed"]);
  assertTerminalRecap(baseTimeout, {
    outcome: "failed", altitude: 0,
    rows: [
      ["impossible", "Base Camp", "failed", 0, true, 0],
      ["recall", "Ridge", "notReached", null, false, 0],
      ["finalFive", "Summit", "notReached", null, false, 0],
    ],
  });
  rendered = renderRecap(baseTimeout.state);
  assert.ok(rendered.rows[0].includes("Time expired."), rendered.rows[0]);

  // Ridge failure after a recorded Base Camp pass.
  const ridgeFail = run();
  passFixtureBase(ridgeFail, "trail");
  ridgeFail.send({ type: "choose", challenge: "permits" });
  ridgeFail.send({ type: "tick" }, 3000);
  draft(ridgeFail, { kind: "recall", guesses: ["Granite", "Boulder"] });
  lock(ridgeFail);
  assert.equal(ridgeFail.state.result.passed, false);
  assert.equal(ridgeFail.state.result.score, 0);
  assert.deepEqual(ridgeFail.send({ type: "continue" }), ["runFailed"]);
  assertTerminalRecap(ridgeFail, {
    outcome: "failed", altitude: 800,
    rows: [
      ["impossible", "Base Camp", "passed", 1, false, 0],
      ["recall", "Ridge", "failed", 0, false, 0],
      ["finalFive", "Summit", "notReached", null, false, 0],
    ],
  });

  // Summit failure after two recorded passes keeps earned altitude.
  const summitFail = run();
  passFixtureBase(summitFail, "weather");
  passFixtureRidge(summitFail, "waypoints");
  finishFixtureSummit(summitFail, ["E", "B", "F"]);
  assertTerminalRecap(summitFail, {
    outcome: "failed", altitude: 3800,
    rows: [
      ["impossible", "Base Camp", "passed", 1, false, 0],
      ["recall", "Ridge", "passed", 5, false, 10],
      ["finalFive", "Summit", "failed", 1, false, 0],
    ],
  });
  rendered = renderRecap(summitFail.state);
  assert.ok(rendered.rows[2].includes("Score 1.") && !rendered.rows[2].includes("Rope"), rendered.rows[2]);

  // A recorded Summit timeout can still succeed and is shown as timed out.
  const summitTimeout = run();
  passFixtureBase(summitTimeout, "trail");
  passFixtureRidge(summitTimeout, "permits");
  finishFixtureSummit(summitTimeout, ["A", "B", "C", "D", "E"], { timeout: true });
  assertTerminalRecap(summitTimeout, {
    outcome: "succeeded", altitude: 3800,
    rows: [
      ["impossible", "Base Camp", "passed", 1, false, 0],
      ["recall", "Ridge", "passed", 5, false, 10],
      ["finalFive", "Summit", "passed", 5, true, 0],
    ],
  });
  rendered = renderRecap(summitTimeout.state);
  assert.ok(rendered.rows[2].includes("Time expired."), rendered.rows[2]);
});

test("overall expiry retains earned altitude and leaves untouched stages unresolved, never fabricated", () => {
  const unresolvedRows = [
    ["impossible", "Base Camp", "unresolved", null, false, 0],
    ["recall", "Ridge", "unresolved", null, false, 0],
    ["finalFive", "Summit", "unresolved", null, false, 0],
  ];

  // Expiry before any stage is attempted: nothing is invented.
  const early = run();
  early.send({ type: "start", mode: "standard" });
  assertRecapUnavailable(early.state);
  early.send({ type: "tick" }, 30 * 60_000);
  assert.equal(early.state.phase, "complete");
  assert.equal(early.state.outcome, "abandoned");
  assert.deepEqual(early.state.results, []);
  assertTerminalRecap(early, { outcome: "abandoned", altitude: 0, rows: unresolvedRows });
  let rendered = renderRecap(early.state);
  assert.ok(rendered.rows.every((row) => row.includes("Unresolved.")), rendered.text);
  assert.ok(!rendered.text.includes("Not reached") && !rendered.text.includes("Score") &&
    !rendered.text.includes("ended the climb"), rendered.text);

  // Expiry during the Base Camp traversal visual: the recorded pass stands,
  // and the recap appears only once the run is terminally abandoned.
  const visual = run();
  startFixtureBase(visual, "trail");
  draft(visual, { kind: "impossible", option: "east" });
  lock(visual);
  visual.send({ type: "continue" });
  assert.equal(visual.state.phase, "visual");
  assertRecapUnavailable(visual.state);
  visual.send({ type: "tick" }, visual.state.expiresAt - visual.time);
  assert.equal(visual.state.phase, "complete");
  assert.equal(visual.state.outcome, "abandoned");
  assertTerminalRecap(visual, {
    outcome: "abandoned", altitude: 800,
    rows: [
      ["impossible", "Base Camp", "passed", 1, false, 0],
      ["recall", "Ridge", "unresolved", null, false, 0],
      ["finalFive", "Summit", "unresolved", null, false, 0],
    ],
  });

  // The Ridge deadline reconciles first as its recorded timeout, then the
  // overall expiry abandons the run before Summit is attempted.
  const ridgeExpiry = run();
  passFixtureBase(ridgeExpiry, "weather");
  ridgeExpiry.send({ type: "choose", challenge: "permits" });
  ridgeExpiry.send({ type: "tick" }, 3000);
  const permits = mountain.stages.recall.find((item) => item.id === "permits");
  draft(ridgeExpiry, { kind: "recall", guesses: permits.answers.slice(0, 5).map((a) => a.text) });
  assertRecapUnavailable(ridgeExpiry.state);
  ridgeExpiry.send({ type: "tick" }, ridgeExpiry.state.expiresAt - ridgeExpiry.time);
  assert.equal(ridgeExpiry.state.phase, "complete");
  assert.equal(ridgeExpiry.state.outcome, "abandoned");
  assert.equal(ridgeExpiry.state.results.length, 2);
  assert.equal(ridgeExpiry.state.results[1].timedOut, true);
  assert.equal(ridgeExpiry.state.results[1].ropeSeconds, 0);
  const summary = assertTerminalRecap(ridgeExpiry, {
    outcome: "abandoned", altitude: 3800,
    rows: [
      ["impossible", "Base Camp", "passed", 1, false, 0],
      ["recall", "Ridge", "passed", 5, true, 0],
      ["finalFive", "Summit", "unresolved", null, false, 0],
    ],
  });
  rendered = renderRecap(ridgeExpiry.state);
  assert.ok(rendered.rows[1].includes("Time expired.") && !rendered.rows[1].includes("Rope"), rendered.rows[1]);
  assert.ok(rendered.rows[2].includes("Unresolved.") && !rendered.rows[2].includes("Not reached"), rendered.rows[2]);

  const before = ridgeExpiry.state;
  assert.deepEqual(ridgeExpiry.send({ type: "continue" }), []);
  assert.deepEqual(ridgeExpiry.send({ type: "tick" }, 1000), []);
  assert.equal(ridgeExpiry.state, before);
  assert.deepEqual(runSummary(ridgeExpiry.state), summary);
});

function playerTestHarness() {
  const { Module } = require("node:module");
  const file = require.resolve("../components/daily-game.tsx"), panel = new Module(file, module);
  const load = Module.createRequire(file);
  const states = [], refs = [];
  let cursor = 0, ref = 0;
  panel.require = (name) => {
    if (name === "react") return {
      ...load(name),
      useState(initial) {
        const i = cursor++;
        states[i] ??= initial;
        return [states[i], (next) => { states[i] = next; }];
      },
      useRef(initial) { return refs[ref++] ??= { current: initial }; },
    };
    return [ "./stage-timer", "./daily-mountain-scene", "./use-daily-run", "./daily-shell", "./base-camp-game" ].includes(name) ? {} : load(name);
  };
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, file);
  return (view, props) => { cursor = ref = 0; return panel.exports[view](props); };
}

function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  return node?.props ? [node, ...elements(node.props.children)] : [];
}

test("Ridge presents each committed guess before the separate result", () => {
  const { renderToStaticMarkup: html } = require("react-dom/server");
  for (const [guesses, timedOut] of [[["Birch", "Pine", "Mount Pine", "Granite"], false], [[], true],
    [["Pine", "Alder", "Willow", "Rowan", "Birch"], true]]) {
    const attempt = run();
    openRecall(attempt);
    if (guesses.length) draft(attempt, { kind: "recall", guesses });
    if (timedOut) attempt.send({ type: "tick" }, 60_000);
    else lock(attempt);
    const { state: { result } } = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
    const render = playerTestHarness(), props = { result, question: mountain.stages.recall[0], onContinue() {} };
    for (let count = 0; guesses.length && count <= guesses.length; count++) {
      const tree = render("SummitResult", props), markup = html(tree);
      assert.doesNotMatch(markup, /Earned altitude|Stage cleared|Time expired|Continue/);
      assert.equal((markup.match(/<li>/g) ?? []).length, count);
      if (count) assert.ok(markup.includes(guesses[count - 1]));
      const control = tree.props.children.at(-1).props;
      assert.equal(control.children, count === guesses.length ? "Show result" : "Reveal next entry");
      control.onClick();
    }
    assert.match(html(render("SummitResult", props)), /Earned altitude.*Continue/s);
    assert.equal(html(render("SummitResult", props)).includes("Time expired"), timedOut);
  }
});

test("Journal transactions compose interleaved tabs, decline stale rows and check locks", () => {
  const { transactRun, chainDraftOperation } = require("../components/use-daily-run.ts");
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const rowsOf = (saved) => saved.journal.ridge.rows;
  const draftRevOf = (saved) => saved.journal.draftRev;
  const makeStorage = () => { const m = new Map(); return { m, storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } } }; };
  const attempt = run(); openRecall(attempt);
  draft(attempt, { kind: "recall", guesses: ["Pine", "Alder", "Willow"] });
  writeRun(storage, attempt.engine, attempt.saved);
  const at = attempt.time, engine = attempt.engine;
  const tx = (base, input, when = at) => transactRun(engine, storage, base, input, when);
  const draftOp = (base, operation) => tx(base, { type: "draftOp", challenge: "permits", operation });
  let r = draftOp(attempt.saved, { kind: "addGuess", guess: "Birch" });
  r = draftOp(attempt.saved, { kind: "addGuess", guess: "Juniper" });
  assert.deepEqual(r.saved.state.draft.guesses, ["Pine", "Alder", "Willow", "Birch", "Juniper"]);
  const full = r.saved.state.draft, fullRows = rowsOf(r.saved);
  r = tx(attempt.saved, { type: "lockChecked", challenge: "permits",
    expected: { kind: "recall", guesses: ["Pine", "Alder", "Willow"] }, rows: rowsOf(attempt.saved), draftRev: draftRevOf(attempt.saved) });
  assert.equal(r.declined, true);
  assert.equal(r.outcome, "conflict");
  assert.deepEqual(r.saved.state.draft, full);
  r = tx(r.saved, { type: "lockChecked", challenge: "permits", expected: full, rows: fullRows, draftRev: draftRevOf(r.saved) });
  assert.equal(r.outcome, "accepted");
  assert.deepEqual(r.saved.state.result.entries.map((entry) => entry.value),
    ["Pine", "Alder", "Willow", "Birch", "Juniper"]);

  const stale = run(); openRecall(stale);
  draft(stale, { kind: "recall", guesses: ["Pine", "Alder"] });
  writeRun(storage, stale.engine, stale.saved);
  const sOp = (base, operation, at = stale.time) => transactRun(stale.engine, storage, base,
    { type: "draftOp", challenge: "permits", operation }, at);
  const pineId = rowsOf(stale.saved)[0].id;
  const pineRev = rowsOf(stale.saved)[0].rev;
  let s = sOp(stale.saved, { kind: "editGuess", id: pineId, from: "Pine", to: "Oak", rev: pineRev });
  assert.equal(rowsOf(s.saved)[0].id, pineId);
  s = sOp(s.saved, { kind: "addGuess", guess: "Pine" }, stale.time + 1);
  assert.deepEqual(s.saved.state.draft.guesses, ["Oak", "Alder", "Pine"]);
  assert.notEqual(rowsOf(s.saved).at(-1).id, pineId);
  const beforeStale = s.saved;
  s = sOp(beforeStale, { kind: "editGuess", id: pineId, from: "Pine", to: "Birch", rev: pineRev });
  assert.equal(s.declined, true);
  s = sOp(beforeStale, { kind: "removeGuess", id: pineId, from: "Pine", rev: pineRev });
  assert.equal(s.declined, true);
  assert.deepEqual(s.saved.state.draft.guesses, ["Oak", "Alder", "Pine"]);
  assert.deepEqual(rowsOf(s.saved), rowsOf(beforeStale));
  s = transactRun(stale.engine, storage, beforeStale, { type: "tick" }, stale.state.deadline);
  assert.deepEqual(s.saved.state.result.entries.map((entry) => entry.value), ["Oak", "Alder", "Pine"]);

  const rapid = run(); openRecall(rapid);
  draft(rapid, { kind: "recall", guesses: ["Pine", "Alder", "Willow"] });
  writeRun(storage, rapid.engine, rapid.saved);
  const rOp = (base, operation) => transactRun(rapid.engine, storage, base,
    { type: "draftOp", challenge: "permits", operation }, rapid.time);
  const [rapidPine, rapidAlder] = rowsOf(rapid.saved).map((row) => row.id);
  const [rapidPineRev, rapidAlderRev] = rowsOf(rapid.saved).map((row) => row.rev);
  let q = rOp(rapid.saved, { kind: "editGuess", id: rapidPine, from: "Pine", to: "Oak", rev: rapidPineRev });
  q = rOp(q.saved, { kind: "editGuess", id: rapidAlder, from: "Alder", to: "Hazel", rev: rapidAlderRev });
  assert.deepEqual(q.saved.state.draft.guesses, ["Oak", "Hazel", "Willow"]);
  assert.deepEqual(rowsOf(q.saved).map((row) => row.id).slice(0, 2), [rapidPine, rapidAlder]);
  q = rOp(q.saved, { kind: "removeGuess", id: rapidPine, from: "Oak", rev: rowsOf(q.saved)[0].rev });
  assert.deepEqual(q.saved.state.draft.guesses, ["Hazel", "Willow"]);
  q = rOp(q.saved, { kind: "addGuess", guess: "Oak" });
  const oakId = rowsOf(q.saved).at(-1).id;
  assert.notEqual(oakId, rapidPine);
  q = rOp(q.saved, { kind: "removeGuess", id: oakId, from: "Oak", rev: rowsOf(q.saved).at(-1).rev });
  assert.deepEqual(q.saved.state.draft.guesses, ["Hazel", "Willow"]);

  // Decisive regression: deleting the only row compacts its journal entry
  // away, but its identity stays retired. A distinct re-added Pine must
  // never be reachable by the deleted row's ID, with or without a reload,
  // and surviving neighbours keep their own IDs.
  for (const [reload, neighbor] of [[false, false], [true, true]]) {
    const a = run(); openRecall(a);
    const fresh = makeStorage();
    let cur = a.saved;
    const doTx = (operation) => {
      const result = transactRun(a.engine, fresh.storage, cur,
        { type: "draftOp", challenge: "permits", operation }, a.time);
      assert.equal(result.declined, false, JSON.stringify(operation));
      cur = result.saved;
      return result;
    };
    let neighborId;
    if (neighbor) { doTx({ kind: "addGuess", guess: "Alder" }); neighborId = rowsOf(cur)[0].id; }
    doTx({ kind: "addGuess", guess: "Pine" });
    const firstPine = rowsOf(cur).at(-1).id;
    const firstPineRev = rowsOf(cur).at(-1).rev;
    doTx({ kind: "removeGuess", id: firstPine, from: "Pine", rev: firstPineRev });
    assert.deepEqual(cur.state.draft.guesses, neighbor ? ["Alder"] : []);
    const restoredEmpty = restoreRun(JSON.stringify(cur.journal), a.engine);
    assert.deepEqual(restoredEmpty.state.draft, cur.state.draft);
    assert.deepEqual(rowsOf(restoredEmpty), rowsOf(cur));
    if (reload) cur = readRun(fresh.storage, a.engine);
    doTx({ kind: "addGuess", guess: "Pine" });
    const secondPine = rowsOf(cur).at(-1).id;
    assert.notEqual(secondPine, firstPine);
    if (neighbor) assert.deepEqual(rowsOf(cur).map((row) => row.id), [neighborId, secondPine]);
    const rowsBefore = rowsOf(cur);
    for (const operation of [
      { kind: "editGuess", id: firstPine, from: "Pine", to: "Oak", rev: firstPineRev },
      { kind: "removeGuess", id: firstPine, from: "Pine", rev: firstPineRev },
    ]) {
      const declinedTx = transactRun(a.engine, fresh.storage, cur,
        { type: "draftOp", challenge: "permits", operation }, a.time);
      assert.equal(declinedTx.declined, true);
      assert.deepEqual(declinedTx.saved.state.draft, cur.state.draft);
      assert.deepEqual(rowsOf(declinedTx.saved), rowsBefore);
    }
    assert.deepEqual(rowsOf(restoreRun(JSON.stringify(cur.journal), a.engine)), rowsBefore);
    assert.deepEqual(readRun(fresh.storage, a.engine).journal.ridge.rows, rowsBefore);
  }

  // Rapid same-tab intentions chain against the intended preceding value
  // and its preallocated successor revision; an intention targeting a row
  // a predecessor removed is blocked and depends on that predecessor.
  const chainedEdit = chainDraftOperation(
    [{ kind: "editGuess", id: "x", from: "Pine", to: "Oak", rev: "rev-pine", nextRev: "rev-oak", operationId: "op-oak" }],
    { kind: "editGuess", id: "x", from: "Pine", to: "Birch", rev: "rev-pine" });
  assert.equal(chainedEdit.blocked, false);
  assert.equal(chainedEdit.dependsOn, "op-oak");
  assert.deepEqual(
    { kind: chainedEdit.operation.kind, id: chainedEdit.operation.id, from: chainedEdit.operation.from,
      to: chainedEdit.operation.to, rev: chainedEdit.operation.rev },
    { kind: "editGuess", id: "x", from: "Oak", to: "Birch", rev: "rev-oak" });
  assert.ok(chainedEdit.operation.nextRev && chainedEdit.operation.nextRev !== "rev-oak");
  assert.ok(chainedEdit.operation.operationId && chainedEdit.operation.nextDraftRev);
  assert.equal(chainDraftOperation([{ kind: "removeGuess", id: "x", from: "Pine", rev: "rev-pine", operationId: "op-rm" }],
    { kind: "editGuess", id: "x", from: "Pine", to: "Birch", rev: "rev-pine" }).blocked, true);
  const chainedRemove = chainDraftOperation(
    [{ kind: "editGuess", id: "x", from: "Pine", to: "Oak", rev: "rev-pine", nextRev: "rev-oak" }],
    { kind: "removeGuess", id: "x", from: "Pine", rev: "rev-pine" });
  assert.equal(chainedRemove.operation.from, "Oak");
  assert.equal(chainedRemove.operation.rev, "rev-oak");

  // Legacy schema-1 journals migrate once under lock: rejected overlay IDs
  // are ignored, fresh identities persist, and a concurrent stale reader
  // adopts the winning migration instead of allocating its own.
  const legacyAttempt = run(); openRecall(legacyAttempt);
  draft(legacyAttempt, { kind: "recall", guesses: ["Pine", "Alder"] });
  const legacyJournal = { ...legacyAttempt.saved.journal, schema: 1 };
  delete legacyJournal.ridge;
  delete legacyJournal.draftRev;
  for (const entry of legacyJournal.entries) {
    const entryAction = entry.action;
    if (entryAction.type === "draft" && entryAction.submission.kind === "recall")
      entry.action = { ...entryAction, rowIds: entryAction.submission.guesses.map((_, i) => `r${i + 1}`) };
  }
  const legacyRaw = JSON.stringify(legacyJournal), legacySaved = restoreRun(legacyRaw, legacyAttempt.engine);
  assert.equal(legacySaved.journal.schema, 1);
  const mig = makeStorage();
  mig.storage.setItem(runKey(legacyAttempt.engine), legacyRaw);
  const m1 = transactRun(legacyAttempt.engine, mig.storage, legacySaved, { type: "tick" }, legacyAttempt.time);
  const migratedRows = rowsOf(m1.saved);
  assert.deepEqual(migratedRows.map((row) => row.value), ["Pine", "Alder"]);
  assert.ok(migratedRows.every((row) => row.id !== "r1" && row.id !== "r2"));
  assert.equal(new Set(migratedRows.map((row) => row.id)).size, 2);
  assert.ok(migratedRows.every((row) => row.rev));
  assert.equal(new Set(migratedRows.map((row) => row.rev)).size, 2);
  assert.ok(m1.saved.journal.draftRev);
  assert.equal(m1.saved.journal.schema, 3);
  const m2 = transactRun(legacyAttempt.engine, mig.storage, legacySaved, { type: "tick" }, legacyAttempt.time);
  assert.deepEqual(rowsOf(m2.saved), migratedRows);
  const m3 = transactRun(legacyAttempt.engine, mig.storage, m1.saved,
    { type: "draftOp", challenge: "permits", operation: { kind: "editGuess", id: migratedRows[0].id, from: "Pine", to: "Oak", rev: migratedRows[0].rev } },
    legacyAttempt.time);
  assert.deepEqual(rowsOf(m3.saved).map((row) => row.id), migratedRows.map((row) => row.id));
  assert.deepEqual(m3.saved.state.draft.guesses, ["Oak", "Alder"]);

  const failRawStore = new Map([[runKey(legacyAttempt.engine), legacyRaw]]);
  const failStorage = { getItem: (k) => failRawStore.get(k) ?? null, setItem: () => { throw new Error("quota"); } };
  const failedMigration = transactRun(legacyAttempt.engine, failStorage, legacySaved,
    { type: "draftOp", challenge: "permits", operation: { kind: "addGuess", guess: "Birch" } }, legacyAttempt.time);
  assert.equal(failedMigration.memory, true);
  assert.equal(failedMigration.outcome, "unavailable");
  assert.deepEqual(failedMigration.saved.state.draft.guesses, ["Pine", "Alder"]);
  assert.deepEqual(failedMigration.staged.state.draft.guesses, ["Pine", "Alder", "Birch"]);
  assert.equal(failRawStore.get(runKey(legacyAttempt.engine)), legacyRaw);

  for (const mutate of [
    (journal) => { journal.ridge.rows[1].id = journal.ridge.rows[0].id; },
    (journal) => { journal.ridge.rows[0].value = "Nope"; },
    (journal) => { journal.ridge.challenge = "other"; },
  ]) {
    const bad = structuredClone(m1.saved.journal);
    mutate(bad);
    assert.equal(restoreRun(JSON.stringify(bad), legacyAttempt.engine), undefined);
  }
  const badStore = makeStorage();
  const badRaw = JSON.stringify({ ...structuredClone(m1.saved.journal),
    ridge: { challenge: "permits", rows: [{ id: "x", value: "Pine" }, { id: "x", value: "Alder" }] } });
  badStore.storage.setItem(runKey(legacyAttempt.engine), badRaw);
  const badTx = transactRun(legacyAttempt.engine, badStore.storage, m1.saved, { type: "tick" }, legacyAttempt.time);
  assert.equal(badTx.incompatible, true);
  assert.equal(badStore.m.get(runKey(legacyAttempt.engine)), badRaw);

  // A stale checked Lock at the deadline still lets the engine resolve the
  // latest accepted draft exactly once as its timeout.
  const lateAttempt = run(); openRecall(lateAttempt);
  const lateStore = makeStorage();
  const lateTx = (base, input, when) => transactRun(lateAttempt.engine, lateStore.storage, base, input, when);
  const lateAdd = lateTx(lateAttempt.saved,
    { type: "draftOp", challenge: "permits", operation: { kind: "addGuess", guess: "Pine" } }, lateAttempt.time);
  const lateId = rowsOf(lateAdd.saved)[0].id;
  let lateCur = lateTx(lateAdd.saved,
    { type: "draftOp", challenge: "permits", operation: { kind: "removeGuess", id: lateId, from: "Pine", rev: rowsOf(lateAdd.saved)[0].rev } }, lateAttempt.time).saved;
  lateCur = lateTx(lateCur,
    { type: "draftOp", challenge: "permits", operation: { kind: "addGuess", guess: "Pine" } }, lateAttempt.time).saved;
  assert.notEqual(rowsOf(lateCur)[0].id, lateId);
  const staleLock = lateTx(lateCur, { type: "lockChecked", challenge: "permits",
    expected: { kind: "recall", guesses: ["Pine"] }, rows: [{ id: lateId, value: "Pine" }] }, lateAttempt.state.deadline);
  assert.equal(staleLock.declined, true);
  assert.equal(staleLock.outcome, "expired");
  assert.equal(staleLock.saved.state.result.timedOut, true);
  assert.deepEqual(staleLock.saved.state.result.entries.map((entry) => entry.value), ["Pine"]);
  assert.equal(staleLock.saved.state.results.length, 2);
  const repeatLock = lateTx(staleLock.saved, { type: "lockChecked", challenge: "permits",
    expected: { kind: "recall", guesses: ["Pine"] }, rows: rowsOf(lateCur) }, lateAttempt.state.deadline + 1);
  assert.equal(repeatLock.saved.state.results.length, 2);

  const ui = playerTestHarness(), sent = [];
  const props = { question: mountain.stages.recall[0], cap: 10, draft: { kind: "recall", guesses: ["Pine", "Alder"] },
    rows: [{ id: "r1", value: "Pine" }, { id: "r2", value: "Alder" }],
    change: value => sent.push(value), lock() { assert.fail("Uncommitted edit locked"); } };
  const input = () => elements(ui("AnswerInput", props)).filter(node => node.props["aria-label"]?.startsWith("Guess "));
  input()[1].props.onFocus();
  input()[1].props.onChange({ target: { value: "Birch" } });
  props.draft.guesses = ["Alder"]; props.rows = [{ id: "r2", value: "Alder" }];
  assert.equal(input()[0].props.value, "Birch");
  props.draft.guesses = []; props.rows = [];
  elements(ui("AnswerInput", props)).find(node => node.props.children === "Lock").props.onClick();
  assert.deepEqual(sent, []);

  const ui2 = playerTestHarness(), sent2 = [];
  let lockCalls = 0;
  const p2 = { question: mountain.stages.recall[0], cap: 10, rows: [{ id: "r1", value: "Pine" }, { id: "r2", value: "Alder" }],
    draft: { kind: "recall", guesses: ["Pine", "Willow"] },
    change: (operation) => sent2.push(operation), lock: () => { lockCalls++; } };
  const in2 = () => elements(ui2("AnswerInput", p2)).filter((node) => node.props["aria-label"]?.startsWith("Guess "));
  const lock2 = () => elements(ui2("AnswerInput", p2)).find((node) => node.props.children === "Lock");
  in2()[0].props.onFocus();
  in2()[0].props.onChange({ target: { value: "" } });
  in2()[0].props.onBlur({ currentTarget: { value: "" } });
  lock2().props.onClick();
  assert.equal(lockCalls, 0, "blur-rejected edit must not lock on the same gesture");
  lock2().props.onClick();
  assert.equal(lockCalls, 1);
  assert.deepEqual(sent2, []);

  // A valid but unacknowledged edit blocks Lock synchronously; once the
  // saved draft acknowledges the exact ID/value, a fresh Lock proceeds.
  const ui3 = playerTestHarness(), sent3 = [];
  let lockCalls3 = 0;
  const p3 = { question: mountain.stages.recall[0], cap: 10, pending: true,
    rows: [{ id: "r1", value: "Pine" }, { id: "r2", value: "Alder" }],
    draft: { kind: "recall", guesses: ["Pine", "Alder"] },
    change: (operation) => sent3.push(operation), lock: () => { lockCalls3++; } };
  const in3 = () => elements(ui3("AnswerInput", p3)).filter((node) => node.props["aria-label"]?.startsWith("Guess "));
  const lock3 = () => elements(ui3("AnswerInput", p3)).find((node) => node.props.children === "Lock");
  in3()[0].props.onFocus();
  in3()[0].props.onChange({ target: { value: "Oak" } });
  in3()[0].props.onBlur({ currentTarget: { value: "Oak" } });
  assert.deepEqual(sent3, [{ kind: "editGuess", id: "r1", from: "Pine", to: "Oak" }]);
  lock3().props.onClick();
  assert.equal(lockCalls3, 0, "unacknowledged edit must not be bypassed by Lock");
  p3.draft.guesses = ["Oak", "Alder"];
  p3.rows = [{ id: "r1", value: "Oak" }, { id: "r2", value: "Alder" }];
  p3.pending = false;
  ui3("AnswerInput", p3);
  ui3("AnswerInput", p3);
  lock3().props.onClick();
  assert.equal(lockCalls3, 1);
});

test("delayed lock acquisition serializes queued intentions and rejects dependents of a failed predecessor", () => {
  const { Module } = require("node:module");
  const attempt = run(); openRecall(attempt);
  draft(attempt, { kind: "recall", guesses: ["Pine"] });
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  writeRun(storage, attempt.engine, attempt.saved);
  const rowId = attempt.saved.journal.ridge.rows[0].id;
  const rowRev = attempt.saved.journal.ridge.rows[0].rev;
  const file = require.resolve("../components/use-daily-run.ts");
  const panel = new Module(file, module);
  const load = Module.createRequire(file);
  const states = [], refs = [];
  let cursor = 0, ref = 0;
  const fakeReact = {
    useState(initial) {
      const i = cursor++;
      if (!(i in states)) states[i] = typeof initial === "function" ? initial() : initial;
      return [states[i], (next) => { states[i] = typeof next === "function" ? next(states[i]) : next; }];
    },
    useRef(initial) { const i = ref++; return refs[i] ??= { current: initial }; },
    useCallback(fn) { return fn; },
    useEffect() {},
  };
  panel.require = (name) => name === "react" ? fakeReact : load(name);
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  const queue = [];
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
    locks: { request: (key, commit) => { queue.push(commit); return Promise.resolve(); } },
  } });
  globalThis.localStorage = storage;
  const realDateNow = Date.now;
  Date.now = () => attempt.time;
  try {
    const { useDailyRun, transactRun } = panel.exports;
    const api = useDailyRun(attempt.engine);
    const edit = (from, to, rev = rowRev) => ({ type: "draftOp", challenge: "permits",
      operation: { kind: "editGuess", id: rowId, from, to, rev } });
    api.send(edit("Pine", "Oak"));
    api.send(edit("Pine", "Birch"));
    assert.equal(queue.length, 2);
    assert.deepEqual(readRun(storage, attempt.engine).state.draft.guesses, ["Pine"]);
    queue.shift()();
    queue.shift()();
    const afterChain = readRun(storage, attempt.engine);
    assert.deepEqual(afterChain.state.draft.guesses, ["Birch"]);
    assert.equal(afterChain.journal.ridge.rows[0].id, rowId);
    const remote = transactRun(attempt.engine, storage, afterChain,
      { type: "draftOp", challenge: "permits", operation: { kind: "editGuess", id: rowId, from: "Birch", to: "Maple", rev: afterChain.journal.ridge.rows[0].rev } },
      attempt.time);
    assert.equal(remote.outcome, "accepted");
    api.send(edit("Birch", "Oak", remote.saved.journal.ridge.rows[0].rev));
    api.send(edit("Birch", "Hazel", remote.saved.journal.ridge.rows[0].rev));
    queue.shift()();
    queue.shift()();
    const afterRemote = readRun(storage, attempt.engine);
    assert.deepEqual(afterRemote.state.draft.guesses, ["Maple"]);
    assert.equal(afterRemote.journal.ridge.rows[0].id, rowId);
  } finally {
    Date.now = realDateNow;
    delete globalThis.localStorage;
    if (navigatorDescriptor) Object.defineProperty(globalThis, "navigator", navigatorDescriptor);
  }
});

test("schema 3 revisions decline same-row ABA edits and stale locks after compaction and reload", () => {
  const { transactRun } = require("../components/use-daily-run.ts");
  const attempt = run(); openRecall(attempt);
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  writeRun(storage, attempt.engine, attempt.saved);
  const tx = (base, input, when = attempt.time) => transactRun(attempt.engine, storage, base, input, when);
  const add = { kind: "addGuess", guess: "Pine" };
  let cur = tx(attempt.saved, { type: "draftOp", challenge: "permits", operation: add }).saved;
  assert.equal(cur.journal.schema, 3);
  const snapshotRows = cur.journal.ridge.rows.map((row) => ({ ...row }));
  const snapshotDraftRev = cur.journal.draftRev;
  const [rowId, rev0] = [snapshotRows[0].id, snapshotRows[0].rev];
  assert.ok(rev0 && snapshotDraftRev);
  // A -> B -> A on the same row: identity and value return to the captured
  // snapshot, but the row and draft revisions have moved on.
  cur = tx(cur, { type: "draftOp", challenge: "permits", operation: { kind: "editGuess", id: rowId, from: "Pine", to: "Oak", rev: rev0 } }).saved;
  assert.equal(cur.journal.ridge.rows[0].id, rowId);
  assert.notEqual(cur.journal.ridge.rows[0].rev, rev0);
  assert.notEqual(cur.journal.draftRev, snapshotDraftRev);
  const rev1 = cur.journal.ridge.rows[0].rev;
  cur = tx(cur, { type: "draftOp", challenge: "permits", operation: { kind: "editGuess", id: rowId, from: "Oak", to: "Pine", rev: rev1 } }).saved;
  assert.deepEqual(cur.state.draft.guesses, ["Pine"]);
  assert.equal(cur.journal.ridge.rows[0].id, rowId);
  assert.notEqual(cur.journal.ridge.rows[0].rev, rev0);
  const abaRows = cur.journal.ridge.rows.map((row) => ({ ...row }));
  const abaDraftRev = cur.journal.draftRev;
  for (const reloaded of [cur, readRun(storage, attempt.engine)]) {
    const staleEdit = tx(reloaded, { type: "draftOp", challenge: "permits",
      operation: { kind: "editGuess", id: rowId, from: "Pine", to: "Birch", rev: rev0 } });
    assert.equal(staleEdit.outcome, "conflict");
    assert.deepEqual(staleEdit.saved.state.draft.guesses, ["Pine"]);
    const staleLock = tx(reloaded, { type: "lockChecked", challenge: "permits",
      expected: { kind: "recall", guesses: ["Pine"] }, rows: snapshotRows, draftRev: snapshotDraftRev });
    assert.equal(staleLock.outcome, "conflict");
    assert.equal(staleLock.saved.state.phase, "active");
  }
  // Add then remove a neighbour: values, IDs and the survivor's revision
  // return to the ABA snapshot, but the draft revision has changed twice,
  // so the captured lock still declines while a fresh one is accepted.
  cur = tx(cur, { type: "draftOp", challenge: "permits", operation: { kind: "addGuess", guess: "Alder" } }).saved;
  const neighbour = cur.journal.ridge.rows.at(-1);
  cur = tx(cur, { type: "draftOp", challenge: "permits",
    operation: { kind: "removeGuess", id: neighbour.id, from: "Alder", rev: neighbour.rev } }).saved;
  assert.deepEqual(cur.state.draft.guesses, ["Pine"]);
  assert.deepEqual(cur.journal.ridge.rows, abaRows);
  assert.notEqual(cur.journal.draftRev, abaDraftRev);
  const staleAfterBaseline = tx(cur, { type: "lockChecked", challenge: "permits",
    expected: { kind: "recall", guesses: ["Pine"] }, rows: abaRows, draftRev: abaDraftRev });
  assert.equal(staleAfterBaseline.outcome, "conflict");
  const fresh = tx(cur, { type: "lockChecked", challenge: "permits",
    expected: { kind: "recall", guesses: ["Pine"] }, rows: abaRows, draftRev: cur.journal.draftRev });
  assert.equal(fresh.outcome, "accepted");
  assert.deepEqual(restoreRun(JSON.stringify(fresh.saved.journal), attempt.engine).state.result,
    fresh.saved.state.result);
});

test("schema 1/2/3 stores validate rows and revisions, migrate once, and preserve recorded scores", () => {
  const { transactRun } = require("../components/use-daily-run.ts");
  const makeStorage = () => { const m = new Map(); return { m, storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }; };

  // Active empty after add/remove compaction is a valid schema 3 record.
  const attempt = run(); openRecall(attempt);
  const seeded = makeStorage();
  writeRun(seeded.storage, attempt.engine, attempt.saved);
  const tx = (base, operation) => transactRun(attempt.engine, seeded.storage, base,
    { type: "draftOp", challenge: "permits", operation }, attempt.time);
  let cur = tx(attempt.saved, { kind: "addGuess", guess: "Pine" }).saved;
  const afterAddDraftRev = cur.journal.draftRev;
  cur = tx(cur, { kind: "removeGuess", id: cur.journal.ridge.rows[0].id, from: "Pine", rev: cur.journal.ridge.rows[0].rev }).saved;
  assert.deepEqual(cur.state.draft.guesses, []);
  assert.deepEqual(cur.journal.ridge.rows, []);
  assert.ok(cur.journal.draftRev && cur.journal.draftRev !== afterAddDraftRev);
  assert.deepEqual(restoreRun(JSON.stringify(cur.journal), attempt.engine).state, cur.state);

  // Malformed schema 3 rows/revisions and draft metadata are rejected.
  const badMutations = [
    (j) => { delete j.ridge.rows[0].rev; },
    (j) => { j.ridge.rows[0].rev = ""; },
    (j) => { j.ridge.rows[1].rev = j.ridge.rows[0].rev; },
    (j) => { j.ridge.rows[1].id = j.ridge.rows[0].id; },
    (j) => { delete j.draftRev; },
    (j) => { j.draftRev = ""; },
    (j) => { j.ridge.rows.reverse(); },
  ];
  const badSource = run(); openRecall(badSource);
  draft(badSource, { kind: "recall", guesses: ["Pine", "Alder"] });
  assert.equal(badSource.saved.journal.schema, 3);
  for (const mutate of badMutations) {
    const bad = structuredClone(badSource.saved.journal);
    mutate(bad);
    assert.equal(restoreRun(JSON.stringify(bad), badSource.engine), undefined);
  }

  // Countdown Ridge carries empty rows and no draft revision.
  const counting = run();
  openBase(counting);
  draft(counting, { kind: "impossible", option: "east" });
  lock(counting);
  counting.send({ type: "continue" });
  finishVisual(counting);
  counting.send({ type: "choose", challenge: "permits" });
  assert.equal(counting.state.phase, "countdown");
  assert.deepEqual(counting.saved.journal.ridge.rows, []);
  assert.equal(counting.saved.journal.draftRev, undefined);
  const countdownBad = structuredClone(counting.saved.journal);
  countdownBad.draftRev = "forged";
  assert.equal(restoreRun(JSON.stringify(countdownBad), counting.engine), undefined);
  const countdownNoRidge = structuredClone(counting.saved.journal);
  delete countdownNoRidge.ridge;
  assert.equal(restoreRun(JSON.stringify(countdownNoRidge), counting.engine), undefined);

  // Schema 2 keeps valid IDs, gains revisions exactly once, and adopts
  // convergently from a stale reader.
  const schema2 = structuredClone(badSource.saved.journal);
  schema2.schema = 2;
  delete schema2.draftRev;
  schema2.ridge.rows = schema2.ridge.rows.map(({ id, value }) => ({ id, value }));
  const schema2Saved = restoreRun(JSON.stringify(schema2), badSource.engine);
  assert.notEqual(schema2Saved, undefined);
  assert.equal(schema2Saved.journal.schema, 2);
  const mig2 = makeStorage();
  mig2.storage.setItem(runKey(badSource.engine), JSON.stringify(schema2));
  const migA = transactRun(badSource.engine, mig2.storage, schema2Saved, { type: "tick" }, badSource.time);
  assert.equal(migA.saved.journal.schema, 3);
  assert.deepEqual(migA.saved.journal.ridge.rows.map((r) => r.id), schema2.ridge.rows.map((r) => r.id));
  assert.ok(migA.saved.journal.ridge.rows.every((r) => r.rev));
  const migB = transactRun(badSource.engine, mig2.storage, schema2Saved, { type: "tick" }, badSource.time);
  assert.deepEqual(migB.saved.journal.ridge.rows, migA.saved.journal.ridge.rows);
  assert.equal(migB.saved.journal.draftRev, migA.saved.journal.draftRev);

  // Recorded results and altitude survive schema 2 -> 3 migration unchanged.
  const done = run(); openRecall(done);
  draft(done, { kind: "recall", guesses: ["Pine", "Alder", "Willow", "Rowan", "Birch"] });
  lock(done);
  const schema2Done = structuredClone(done.saved.journal);
  schema2Done.schema = 2;
  const doneSaved = restoreRun(JSON.stringify(schema2Done), done.engine);
  assert.notEqual(doneSaved, undefined);
  const migDone = makeStorage();
  migDone.storage.setItem(runKey(done.engine), JSON.stringify(schema2Done));
  const migratedDone = transactRun(done.engine, migDone.storage, doneSaved, { type: "tick" }, done.time).saved;
  assert.deepEqual(migratedDone.state.results, done.state.results);
  assert.equal(migratedDone.state.altitude, done.state.altitude);
  assert.deepEqual(restoreRun(JSON.stringify(migratedDone.journal), done.engine).state.results, done.state.results);
});

test("an observed durable removal is not resurrected and failed writes leave bytes unchanged", () => {
  const { transactRun } = require("../components/use-daily-run.ts");
  const attempt = run(); openRecall(attempt);
  draft(attempt, { kind: "recall", guesses: ["Pine"] });
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  writeRun(storage, attempt.engine, attempt.saved);
  const key = runKey(attempt.engine);
  store.delete(key);
  const removed = transactRun(attempt.engine, storage, attempt.saved,
    { type: "draftOp", challenge: "permits", operation: { kind: "addGuess", guess: "Alder" } }, attempt.time);
  assert.equal(removed.missing, true);
  assert.equal(removed.outcome, "unavailable");
  assert.equal(store.has(key), false);
  const removedTick = transactRun(attempt.engine, storage, attempt.saved, { type: "tick" }, attempt.time);
  assert.equal(removedTick.missing, true);
  assert.equal(store.has(key), false);

  writeRun(storage, attempt.engine, attempt.saved);
  const rawBefore = store.get(key);
  const quotaStorage = { getItem: (k) => store.get(k) ?? null, setItem: () => { throw new Error("quota"); } };
  const failed = transactRun(attempt.engine, quotaStorage, attempt.saved,
    { type: "draftOp", challenge: "permits", operation: { kind: "addGuess", guess: "Birch" } }, attempt.time);
  assert.equal(failed.outcome, "unavailable");
  assert.equal(failed.memory, true);
  assert.deepEqual(failed.saved.state.draft.guesses, ["Pine"]);
  assert.deepEqual(failed.staged.state.draft.guesses, ["Pine", "Birch"]);
  assert.equal(store.get(key), rawBefore);
});

test("Summit draft revision guards stale toggles and locks, and the cap declines without a write", () => {
  const { transactRun } = require("../components/use-daily-run.ts");
  const attempt = run(); openSummit(attempt);
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  writeRun(storage, attempt.engine, attempt.saved);
  assert.equal(attempt.saved.journal.ridge, undefined);
  assert.ok(attempt.saved.journal.draftRev);
  const tx = (base, input) => transactRun(attempt.engine, storage, base, input, attempt.time);
  const rev0 = attempt.saved.journal.draftRev;
  let cur = tx(attempt.saved, { type: "draftOp", challenge: "summit",
    operation: { kind: "toggleStatement", id: "A", selected: true, draftRev: rev0 } });
  assert.equal(cur.outcome, "accepted");
  assert.notEqual(cur.saved.journal.draftRev, rev0);
  const staleToggle = tx(cur.saved, { type: "draftOp", challenge: "summit",
    operation: { kind: "toggleStatement", id: "B", selected: true, draftRev: rev0 } });
  assert.equal(staleToggle.outcome, "conflict");
  assert.deepEqual(staleToggle.saved.state.draft.statements, ["A"]);
  cur = tx(cur.saved, { type: "draftOp", challenge: "summit",
    operation: { kind: "toggleStatement", id: "B", selected: true, draftRev: cur.saved.journal.draftRev } });
  assert.equal(cur.outcome, "accepted");
  for (const id of ["C", "D", "E"]) {
    cur = tx(cur.saved, { type: "draftOp", challenge: "summit",
      operation: { kind: "setStatement", id, selected: true, draftRev: cur.saved.journal.draftRev } });
    assert.equal(cur.outcome, "accepted", id);
  }
  assert.deepEqual(cur.saved.state.draft.statements, ["A", "B", "C", "D", "E"]);
  const rawAtCap = store.get(runKey(attempt.engine));
  const overCap = tx(cur.saved, { type: "draftOp", challenge: "summit",
    operation: { kind: "toggleStatement", id: "F", selected: true, draftRev: cur.saved.journal.draftRev } });
  assert.equal(overCap.outcome, "conflict");
  assert.equal(store.get(runKey(attempt.engine)), rawAtCap);
  const staleLock = tx(cur.saved, { type: "lockChecked", challenge: "summit",
    expected: { kind: "finalFive", statements: ["A", "B", "C", "D", "E"] }, draftRev: rev0 });
  assert.equal(staleLock.outcome, "conflict");
  const wrongChallenge = tx(cur.saved, { type: "lockChecked", challenge: "permits",
    expected: { kind: "finalFive", statements: ["A", "B", "C", "D", "E"] }, draftRev: cur.saved.journal.draftRev });
  assert.equal(wrongChallenge.outcome, "conflict");
  const locked = tx(cur.saved, { type: "lockChecked", challenge: "summit",
    expected: { kind: "finalFive", statements: ["A", "B", "C", "D", "E"] }, draftRev: cur.saved.journal.draftRev });
  assert.equal(locked.outcome, "accepted");
  assert.equal(locked.saved.state.result.passed, true);
  assert.equal(locked.saved.journal.draftRev, undefined);
});

test("fixture Base activation is one transaction and production answers commit exactly once", () => {
  const { transactRun } = require("../components/use-daily-run.ts");
  const attempt = run(); openBase(attempt);
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  writeRun(storage, attempt.engine, attempt.saved);
  assert.ok(attempt.saved.journal.draftRev);
  const chosen = transactRun(attempt.engine, storage, attempt.saved,
    { type: "chooseAndLock", challenge: "trail", option: "east", draftRev: attempt.saved.journal.draftRev }, attempt.time);
  assert.equal(chosen.outcome, "accepted");
  assert.equal(chosen.saved.state.results.length, 1);
  assert.deepEqual(chosen.saved.state.result.submission, { kind: "impossible", option: "east" });
  const interloper = transactRun(attempt.engine, storage, attempt.saved,
    { type: "chooseAndLock", challenge: "trail", option: "west", draftRev: attempt.saved.journal.draftRev }, attempt.time);
  assert.notEqual(interloper.outcome, "accepted");
  assert.equal(interloper.saved.state.results.length, 1);
  assert.deepEqual(interloper.saved.state.result.submission, { kind: "impossible", option: "east" });

  const production = officialRun();
  assert.equal(production.attempt.saved.journal.draftRev, undefined);
  assert.equal(production.attempt.saved.journal.ridge, undefined);
  const pStore = new Map(), pStorage = { getItem: (k) => pStore.get(k) ?? null, setItem: (k, v) => pStore.set(k, v) };
  writeRun(pStorage, production.attempt.engine, production.attempt.saved);
  const correct = production.question.options.find((o) => o.classification === "correct").id;
  const answer = { type: "answer", challenge: production.question.id, option: correct };
  const first = transactRun(production.attempt.engine, pStorage, production.attempt.saved, answer, production.attempt.time);
  assert.equal(first.outcome, "accepted");
  assert.equal(first.saved.state.results.length, 1);
  const repeat = transactRun(production.attempt.engine, pStorage, production.attempt.saved, answer, production.attempt.time);
  assert.notEqual(repeat.outcome, "accepted");
  assert.equal(repeat.saved.state.results.length, 1);
  assert.deepEqual(readRun(pStorage, production.attempt.engine).state.results, first.saved.state.results);

  const lateProduction = officialRun();
  const lateStore = new Map(), lateStorage = { getItem: (k) => lateStore.get(k) ?? null, setItem: (k, v) => lateStore.set(k, v) };
  writeRun(lateStorage, lateProduction.attempt.engine, lateProduction.attempt.saved);
  const late = transactRun(lateProduction.attempt.engine, lateStorage, lateProduction.attempt.saved,
    { type: "answer", challenge: lateProduction.question.id, option: correct }, lateProduction.attempt.state.deadline);
  assert.equal(late.outcome, "expired");
  assert.equal(late.saved.state.results.length, 1);
  assert.equal(late.saved.state.results[0].timedOut, true);
});

test("AnswerInput IME Enter does not commit and a delayed edit blocks Lock in the same gesture", () => {
  const ui = playerTestHarness(), sent = [];
  let lockCalls = 0;
  const props = { question: mountain.stages.recall[0], cap: 10, draftRev: "draft-1",
    rows: [{ id: "r1", value: "Pine", rev: "rev-pine" }, { id: "r2", value: "Alder", rev: "rev-alder" }],
    draft: { kind: "recall", guesses: ["Pine", "Alder"] },
    change: (operation) => { sent.push(operation); return new Promise(() => {}); },
    lock: () => { lockCalls++; } };
  const guessInput = () => elements(ui("AnswerInput", props)).filter((node) => node.props["aria-label"]?.startsWith("Guess "));
  const lockButton = () => elements(ui("AnswerInput", props)).find((node) => node.props.children === "Lock");
  guessInput()[0].props.onFocus();
  guessInput()[0].props.onChange({ target: { value: "Oak" } });
  guessInput()[0].props.onBlur({ currentTarget: { value: "Oak" } });
  assert.deepEqual(sent, [{ kind: "editGuess", id: "r1", from: "Pine", to: "Oak", rev: "rev-pine" }]);
  lockButton().props.onClick();
  assert.equal(lockCalls, 0, "unacknowledged edit must block Lock synchronously");
  // IME composition Enter confirms the candidate; it must not blur/commit.
  guessInput()[0].props.onFocus();
  guessInput()[0].props.onChange({ target: { value: "Oa" } });
  let blurred = false;
  guessInput()[0].props.onKeyDown({ key: "Enter", nativeEvent: { isComposing: true },
    preventDefault() { assert.fail("IME Enter must not be prevented"); },
    currentTarget: { blur() { blurred = true; } } });
  assert.equal(blurred, false);
  assert.equal(sent.length, 1);
  guessInput()[0].props.onCompositionStart();
  guessInput()[0].props.onKeyDown({ key: "Enter", nativeEvent: {},
    preventDefault() { assert.fail("composing Enter must not submit"); },
    currentTarget: { blur() { blurred = true; } } });
  assert.equal(blurred, false);
  guessInput()[0].props.onCompositionEnd();
  guessInput()[0].props.onKeyDown({ key: "Enter", nativeEvent: { isComposing: false },
    preventDefault() {}, currentTarget: { blur() { blurred = true; } } });
  assert.equal(blurred, true);
});

test("hook queues rapid Summit selections on local intent and reports rejected locks unavailable", async () => {
  const { Module } = require("node:module");
  const attempt = run(); openSummit(attempt);
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  writeRun(storage, attempt.engine, attempt.saved);
  const file = require.resolve("../components/use-daily-run.ts");
  const panel = new Module(file, module);
  const load = Module.createRequire(file);
  const states = [], refs = [];
  let cursor = 0, ref = 0;
  const fakeReact = {
    useState(initial) {
      const i = cursor++;
      if (!(i in states)) states[i] = typeof initial === "function" ? initial() : initial;
      return [states[i], (next) => { states[i] = typeof next === "function" ? next(states[i]) : next; }];
    },
    useRef(initial) { const i = ref++; return refs[i] ??= { current: initial }; },
    useCallback(fn) { return fn; },
    useEffect() {},
  };
  panel.require = (name) => name === "react" ? fakeReact : load(name);
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  const queue = [];
  const locks = { request: (key, commit) => { queue.push(commit); return Promise.resolve(); } };
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks } });
  globalThis.localStorage = storage;
  const realDateNow = Date.now;
  Date.now = () => attempt.time;
  try {
    const { useDailyRun } = panel.exports;
    const api = useDailyRun(attempt.engine);
    const rev0 = attempt.saved.journal.draftRev;
    const toggle = (id) => ({ type: "draftOp", challenge: "summit",
      operation: { kind: "toggleStatement", id, selected: true, draftRev: rev0 } });
    // Three selections arrive before React can re-render the draft between
    // them; the third re-clicks A, so queued intent deselects it again.
    api.send(toggle("A"));
    api.send(toggle("B"));
    api.send(toggle("A"));
    assert.equal(queue.length, 3);
    assert.deepEqual(readRun(storage, attempt.engine).state.draft.statements, []);
    queue.shift()(); queue.shift()(); queue.shift()();
    assert.deepEqual(readRun(storage, attempt.engine).state.draft.statements, ["B"]);
    // A stale observation made before those commits now conflicts.
    api.send(toggle("C"));
    queue.shift()();
    assert.deepEqual(readRun(storage, attempt.engine).state.draft.statements, ["B"]);
    // A rejected Web Lock promise resolves unavailable and writes nothing.
    locks.request = () => Promise.reject(new Error("lock unavailable"));
    const outcome = await api.send(toggle("D"));
    assert.equal(outcome, "unavailable");
    assert.deepEqual(readRun(storage, attempt.engine).state.draft.statements, ["B"]);
  } finally {
    Date.now = realDateNow;
    delete globalThis.localStorage;
    if (navigatorDescriptor) Object.defineProperty(globalThis, "navigator", navigatorDescriptor);
  }
});

// --- Task 002: approved production rules (D02-D04, production-1) ---

const { productionRules, productionEngine, productionExpeditionOutcome, productionValidator } =
  require("../game/production-rules.ts");
const { createRunEngine: createEngineForTest } = require("../game/run.ts");

function syntheticMountain() {
  const base = fixtureMountain(date);
  const sources = [{ label: "Synthetic production test source" }];
  const recall = (id, category, prefix) => ({ kind: "recall", id, category, sources, format: "bounded",
    prompt: `Name the synthetic ${category} register.`,
    answers: Array.from({ length: 16 }, (_, i) => ({ id: `${id}-a${i + 1}`, text: `${prefix}${i + 1}`,
      aliases: i === 0 ? [`Mount ${prefix}1`] : [] })) });
  const impossible = (id, category, prefix) => ({ kind: "impossible", id, category, sources,
    prompt: `Synthetic ${category} question?`,
    options: [
      { id: `${prefix}-correct`, text: "Correct peak", classification: "correct", explanation: "Correct explanation." },
      { id: `${prefix}-plausible`, text: "Plausible peak", classification: "plausibleWrong", explanation: "Plausible explanation." },
      { id: `${prefix}-impossible`, text: "Impossible peak", classification: "impossible", explanation: "Impossible explanation." },
    ] });
  return { ...base, version: "synthetic-production-test-1", publication: "published", stages: {
    impossible: [impossible("synth-base-a", "Synthetic trails", "a"), impossible("synth-base-b", "Synthetic weather", "b")],
    recall: [recall("synth-ridge-a", "Synthetic north register", "North"), recall("synth-ridge-b", "Synthetic south register", "South")],
    finalFive: { kind: "finalFive", id: "synth-summit", category: "Synthetic summit", sources,
      prompt: "Synthetic summit register.",
      statements: Array.from({ length: 10 }, (_, i) => ({ id: `S${i + 1}`,
        text: `Synthetic statement ${i + 1} is recorded in the register.`, true: i < 5,
        explanation: `Synthetic explanation ${i + 1}.` })) },
  } };
}
function prodAttempt(mountain = syntheticMountain()) {
  return run(productionRules, productionEngine(mountain));
}
function prodOpenBase(attempt, mode = "standard") {
  attempt.send({ type: "start", mode });
  attempt.send({ type: "choose", challenge: "synth-base-a" });
  assert.equal(attempt.state.phase, "countdown");
  const opensAt = attempt.state.opensAt;
  attempt.send({ type: "present" }, 3000);
  assert.equal(attempt.state.phase, "active");
  assert.equal(attempt.state.deadline, opensAt + 20_000);
  assert.equal(attempt.state.expiresAt, opensAt + 900_000);
  return opensAt;
}
function prodAnswer(attempt, option) {
  return attempt.send({ type: "answer", challenge: "synth-base-a", option });
}
function prodOpenRidge(attempt, baseOption = "a-correct") {
  prodAnswer(attempt, baseOption);
  assert.equal(attempt.state.phase, "resolved");
  attempt.send({ type: "continue" });
  finishVisual(attempt);
  assert.deepEqual([attempt.state.phase, attempt.state.stage], ["category", "recall"]);
  attempt.send({ type: "choose", challenge: "synth-ridge-a" });
  assert.equal(attempt.state.phase, "countdown");
  // Independently captured opening timestamp, recorded before the opening
  // tick: the deadline must be exactly this plus the approved 60,000ms.
  const opensAt = attempt.state.opensAt;
  attempt.send({ type: "tick" }, 3000);
  assert.deepEqual([attempt.state.phase, attempt.state.stage], ["active", "recall"]);
  assert.equal(attempt.time, opensAt);
  assert.equal(attempt.state.deadline, opensAt + 60_000);
  return { opensAt, deadline: attempt.state.deadline };
}
function prodDraftRidge(attempt, guesses) {
  return draft(attempt, { kind: "recall", guesses });
}
function prodOpenSummit(attempt) {
  attempt.send({ type: "continue" });
  finishVisual(attempt);
  assert.equal(attempt.state.phase, "summitIntro");
  attempt.send({ type: "beginSummit" });
  assert.equal(attempt.state.phase, "countdown");
  // Independently captured opening timestamp (the countdown's opensAt,
  // recorded before the opening tick). The actual deadline must equal it
  // plus 45,000ms base plus the committed Rope bonus, so the 3,000ms
  // countdown itself is excluded from answer time. Covers 45,000ms with
  // no Rope, 60,000ms at maximum Rope, and partial-Rope durations.
  const opensAt = attempt.state.opensAt;
  const rope = attempt.state.results.find((r) => r.stage === "recall")?.ropeSeconds ?? 0;
  attempt.send({ type: "tick" }, 3000);
  assert.deepEqual([attempt.state.phase, attempt.state.stage], ["active", "finalFive"]);
  assert.equal(attempt.time, opensAt);
  assert.equal(attempt.state.deadline, opensAt + 45_000 + rope * 1000);
  return rope;
}
function prodFinishSummit(attempt) {
  attempt.send({ type: "continue" });
  if (attempt.state.phase === "visual") finishVisual(attempt);
}

test("production rules are pinned, versioned and universal in every mode from presentation", () => {
  assert.equal(productionRules.version, "production-1");
  assert.equal(productionRules.countdownMs, 3000);
  assert.deepEqual(productionRules.attempt, { starts: "firstTimedChallenge",
    durationMs: { standard: 900_000, extended: 900_000, untimed: 900_000 } });
  for (const mode of ["standard", "extended", "untimed"]) {
    assert.deepEqual(productionRules.timeMs[mode], { impossible: 20_000, recall: 60_000, finalFive: 45_000 });
    assert.equal(productionRules.ridge.ropeSeconds[mode], 15);
  }
  assert.deepEqual(productionRules.altitude, { start: 0, minimum: 0, maximum: 10_000,
    ridge: { gain: 600, loss: 300, floor: "stageStart" }, summit: { gain: 640, loss: 320, floor: "stageStart" } });
  assert.deepEqual(productionRules.base, { interaction: "immediate", plausiblePass: true,
    correctAltitude: 800, plausibleAltitude: 100 });
  assert.equal("correctScore" in productionRules.base, false);
  assert.deepEqual(productionRules.ridge, { cap: 10, passNet: 5, penalty: 1,
    ropeSeconds: { standard: 15, extended: 15, untimed: 15 } });
  assert.deepEqual(productionRules.summit, { cap: 5, passNet: 3, penalty: 1 });
  assert.deepEqual(validateMountain(syntheticMountain()), []);

  // Every legacy mode identifier starts and times identically; waiting
  // through category/countdown consumes neither stage nor overall time.
  for (const mode of ["standard", "extended", "untimed"]) {
    const attempt = prodAttempt();
    attempt.send({ type: "start", mode });
    assert.equal(attempt.state.expiresAt, null);
    attempt.send({ type: "choose", challenge: "synth-base-a" }, 60_000);
    assert.equal(attempt.state.expiresAt, null);
    const presentedAt = attempt.time + 3000;
    attempt.send({ type: "present" }, 3000);
    assert.equal(attempt.state.mode, mode);
    assert.equal(attempt.state.deadline - presentedAt, 20_000);
    assert.equal(attempt.state.expiresAt - presentedAt, 900_000);
  }
  // An invalid mode identifier is rejected without starting a run.
  const invalid = prodAttempt();
  invalid.send({ type: "start", mode: "bogus" });
  assert.equal(invalid.state.phase, "intro");
  assert.equal(invalid.saved.journal.entries.length, 0);
});

test("production Base classifications earn exact altitude, score null, and lock once", () => {
  const cases = [
    ["a-correct", 800, true, "correct"],
    ["a-plausible", 100, true, "plausibleWrong"],
  ];
  for (const [option, altitude, passed, classification] of cases) {
    const attempt = prodAttempt();
    prodOpenBase(attempt);
    prodAnswer(attempt, option);
    assert.equal(attempt.state.result.passed, passed);
    assert.equal(attempt.state.result.score, null);
    assert.equal(attempt.state.altitude, altitude);
    assert.equal(attempt.state.result.entries[0].classification, classification);
    const savedAfterLock = attempt.saved;
    assert.deepEqual(prodAnswer(attempt, "a-impossible"), []);
    assert.equal(attempt.saved, savedAfterLock);
    assert.equal(attempt.state.results.length, 1);
    attempt.send({ type: "continue" });
    finishVisual(attempt);
    assert.deepEqual([attempt.state.phase, attempt.state.stage], ["category", "recall"]);
  }
  const impossible = prodAttempt();
  prodOpenBase(impossible);
  prodAnswer(impossible, "a-impossible");
  assert.deepEqual([impossible.state.phase, impossible.state.outcome, impossible.state.altitude],
    ["complete", "failed", 0]);
  assert.equal(impossible.state.results[0].score, null);
  assert.equal(productionExpeditionOutcome(impossible.state), "expedition-ended");

  const timedOut = prodAttempt();
  prodOpenBase(timedOut);
  timedOut.send({ type: "tick" }, 20_000);
  assert.deepEqual([timedOut.state.phase, timedOut.state.outcome, timedOut.state.altitude],
    ["complete", "failed", 0]);
  assert.deepEqual(timedOut.state.results[0].entries, []);
  assert.equal(timedOut.state.results[0].timedOut, true);
  assert.equal(timedOut.state.results[0].score, null);
});

test("production Ridge net, altitude floor, duplicates and Rope match the approved table", () => {
  const north = (n) => Array.from({ length: n }, (_, i) => `North${i + 1}`);
  const scenarios = [
    { name: "five correct early caps Rope", guesses: north(5), advance: 10_000, gain: 3000, pass: true, rope: 15 },
    { name: "Rope floors remaining seconds", guesses: north(5), advance: 47_001, gain: 3000, pass: true, rope: 12 },
    { name: "sub-second remaining earns zero Rope", guesses: north(5), advance: 59_500, gain: 3000, pass: true, rope: 0 },
    { name: "four correct fails but keeps altitude", guesses: north(4), advance: 0, gain: 2400, pass: false, rope: 0 },
    { name: "six correct one wrong passes at net five", guesses: [...north(6), "Bogus1"], advance: 0, gain: 3300, pass: true, rope: 15 },
    { name: "alias duplicate occupies a slot for neither reward nor penalty",
      guesses: [...north(5), "Mount North1", "Bogus1"], advance: 0, gain: 2700, pass: false, rope: 0 },
    { name: "negative net floors stage gain at zero", guesses: ["Bogus1", "Bogus2", "Bogus3"], advance: 0, gain: 0, pass: false, rope: 0 },
    { name: "ten correct reaches the Ridge maximum without auto-locking", guesses: north(10), advance: 0, gain: 6000, pass: true, rope: 15 },
  ];
  for (const scenario of scenarios) {
    const attempt = prodAttempt();
    prodOpenBase(attempt);
    prodOpenRidge(attempt);
    prodDraftRidge(attempt, scenario.guesses);
    assert.equal(attempt.state.phase, "active", scenario.name);
    lock(attempt, scenario.advance);
    const { result } = attempt.state;
    assert.equal(result.timedOut, false, scenario.name);
    assert.equal(result.passed, scenario.pass, scenario.name);
    assert.equal(result.ropeSeconds, scenario.rope, scenario.name);
    assert.equal(result.to - result.from, scenario.gain, scenario.name);
    assert.equal(attempt.state.altitude, 800 + scenario.gain, scenario.name);
    if (scenario.name.includes("alias duplicate"))
      assert.ok(result.entries.some((entry) => entry.classification === "duplicate"), scenario.name);
    // Repeated Lock never duplicates scoring.
    const saved = attempt.saved;
    assert.deepEqual(lock(attempt), []);
    assert.equal(attempt.saved, saved);
    if (!scenario.pass) {
      attempt.send({ type: "continue" });
      if (attempt.state.phase === "visual") finishVisual(attempt);
      assert.deepEqual([attempt.state.phase, attempt.state.outcome], ["complete", "failed"], scenario.name);
      assert.equal(attempt.state.altitude, 800 + scenario.gain, scenario.name);
      assert.equal(productionExpeditionOutcome(attempt.state), "expedition-ended", scenario.name);
    }
  }

  // Timeout scores the authoritative saved draft, banks zero Rope, and the
  // passed Summit timer then runs at its 45-second base.
  const timed = prodAttempt();
  prodOpenBase(timed);
  prodOpenRidge(timed);
  prodDraftRidge(timed, north(5));
  timed.send({ type: "tick" }, 60_000);
  assert.equal(timed.state.result.timedOut, true);
  assert.equal(timed.state.result.passed, true);
  assert.equal(timed.state.result.ropeSeconds, 0);
  assert.equal(timed.state.altitude, 3800);
  assert.equal(prodOpenSummit(timed), 0);

  // Empty timeout and empty manual Lock both fail with zero gain.
  for (const useTimeout of [true, false]) {
    const empty = prodAttempt();
    prodOpenBase(empty);
    prodOpenRidge(empty);
    if (useTimeout) empty.send({ type: "tick" }, 60_000); else lock(empty);
    assert.equal(empty.state.result.passed, false);
    assert.equal(empty.state.result.score, 0);
    assert.equal(empty.state.altitude, 800);
    assert.deepEqual(empty.state.result.entries, []);
  }
});

test("production Summit boundaries, altitude floor and Rope timers match the approved table", () => {
  const reachSummit = (ropeAdvance) => {
    const attempt = prodAttempt();
    prodOpenBase(attempt);
    prodOpenRidge(attempt);
    prodDraftRidge(attempt, ["North1", "North2", "North3", "North4", "North5"]);
    if (ropeAdvance === "timeout") attempt.send({ type: "tick" }, 60_000); else lock(attempt, ropeAdvance);
    assert.equal(attempt.state.result.passed, true);
    const rope = prodOpenSummit(attempt);
    return { attempt, rope };
  };
  assert.equal(reachSummit(10_000).rope, 15);
  assert.equal(reachSummit(47_001).rope, 12);
  assert.equal(reachSummit("timeout").rope, 0);

  const cases = [
    [["S1", "S2", "S3", "S4", "S5"], 3200, true],
    [["S1", "S2", "S3", "S4", "S6"], 2240, true],
    [["S1", "S2", "S3", "S4"], 2560, true],
    [["S1", "S2", "S3"], 1920, true],
    [["S1", "S2", "S3", "S6"], 1600, false],
    [["S1", "S2", "S3", "S6", "S7"], 1280, false],
    [["S1", "S2"], 1280, false],
    [["S6", "S7"], 0, false],
  ];
  for (const [selections, gain, pass] of cases) {
    const { attempt } = reachSummit(10_000);
    draft(attempt, { kind: "finalFive", statements: selections });
    assert.equal(attempt.state.phase, "active", selections.join(","));
    lock(attempt);
    assert.equal(attempt.state.result.passed, pass, selections.join(","));
    assert.equal(attempt.state.result.to - attempt.state.result.from, gain, selections.join(","));
    assert.equal(attempt.state.altitude, 3800 + gain, selections.join(","));
    prodFinishSummit(attempt);
    assert.equal(attempt.state.outcome, pass ? "succeeded" : "failed", selections.join(","));
    assert.equal(attempt.state.altitude, 3800 + gain, selections.join(","));
  }

  // Saved selections score on timeout; an empty timeout fails at zero gain.
  const timed = reachSummit(10_000).attempt;
  draft(timed, { kind: "finalFive", statements: ["S2", "S6"] });
  timed.send({ type: "tick" }, timed.state.deadline - timed.time);
  assert.equal(timed.state.result.timedOut, true);
  assert.equal(timed.state.result.to - timed.state.result.from, 320);
  const emptyTimed = reachSummit(10_000).attempt;
  emptyTimed.send({ type: "tick" }, emptyTimed.state.deadline - emptyTimed.time);
  assert.deepEqual(emptyTimed.state.result.entries, []);
  assert.equal(emptyTimed.state.altitude, 3800);
  assert.equal(emptyTimed.state.result.passed, false);
});

test("production minimum and perfect expeditions, expiry precedence and terminal presentation", () => {
  const completeSummit = (attempt, selections) => {
    draft(attempt, { kind: "finalFive", statements: selections });
    lock(attempt);
    prodFinishSummit(attempt);
  };
  // Minimum successful expedition: 100 + 3,000 + 1,920 = 5,020 (< 10,000).
  const minimum = prodAttempt();
  prodOpenBase(minimum);
  prodOpenRidge(minimum, "a-plausible");
  prodDraftRidge(minimum, ["North1", "North2", "North3", "North4", "North5"]);
  lock(minimum);
  prodOpenSummit(minimum);
  completeSummit(minimum, ["S1", "S2", "S3"]);
  assert.deepEqual([minimum.state.outcome, minimum.state.altitude], ["succeeded", 5020]);
  assert.equal(productionExpeditionOutcome(minimum.state), "summit-conquered");

  // Perfect expedition: 800 + 6,000 + 3,200 = 10,000.
  const perfect = prodAttempt();
  prodOpenBase(perfect);
  prodOpenRidge(perfect);
  prodDraftRidge(perfect, Array.from({ length: 10 }, (_, i) => `North${i + 1}`));
  lock(perfect);
  prodOpenSummit(perfect);
  completeSummit(perfect, ["S1", "S2", "S3", "S4", "S5"]);
  assert.deepEqual([perfect.state.outcome, perfect.state.altitude], ["succeeded", 10_000]);
  assert.equal(productionExpeditionOutcome(perfect.state), "perfect-expedition");

  // Overall expiry before the Summit stage can be reached: the Ridge
  // timeout result commits first (exactly once), then the run expires.
  const expiring = prodAttempt();
  prodOpenBase(expiring);
  prodOpenRidge(expiring);
  prodDraftRidge(expiring, ["North1", "North2", "North3", "North4", "North5"]);
  expiring.send({ type: "tick" }, expiring.state.expiresAt - expiring.time);
  assert.deepEqual([expiring.state.phase, expiring.state.outcome, expiring.state.altitude],
    ["complete", "abandoned", 3800]);
  assert.equal(expiring.state.results.length, 2);
  assert.equal(expiring.state.results[1].timedOut, true);
  assert.equal(productionExpeditionOutcome(expiring.state), "expedition-expired");

  // Coincident stage/overall deadlines: stage resolves first; a passing
  // Ridge would advance, so the expired window then abandons the run.
  const coinc = prodAttempt();
  const baseOpens = prodOpenBase(coinc);
  prodAnswer(coinc, "a-correct");
  coinc.send({ type: "continue" });
  finishVisual(coinc);
  const expiresAt = baseOpens + 900_000;
  coinc.send({ type: "choose", challenge: "synth-ridge-a" }, expiresAt - 63_000 - coinc.time);
  coinc.send({ type: "tick" }, 3000);
  assert.equal(coinc.state.deadline, expiresAt);
  prodDraftRidge(coinc, ["North1", "North2", "North3", "North4", "North5"]);
  coinc.send({ type: "tick" }, 60_000);
  assert.deepEqual([coinc.state.phase, coinc.state.outcome, coinc.state.altitude],
    ["complete", "abandoned", 3800]);
  assert.equal(coinc.state.results[1].timedOut, true);
  assert.equal(coinc.state.results.length, 2);

  // Coincident deadlines where the stage resolution is terminal (Ridge
  // fails): the determined failure stands instead of expiry.
  const coincFail = prodAttempt();
  const failBaseOpens = prodOpenBase(coincFail);
  prodAnswer(coincFail, "a-correct");
  coincFail.send({ type: "continue" });
  finishVisual(coincFail);
  const failExpires = failBaseOpens + 900_000;
  coincFail.send({ type: "choose", challenge: "synth-ridge-a" }, failExpires - 63_000 - coincFail.time);
  coincFail.send({ type: "tick" }, 3000);
  assert.equal(coincFail.state.deadline, failExpires);
  prodDraftRidge(coincFail, ["Bogus1"]);
  coincFail.send({ type: "tick" }, 60_000);
  assert.equal(coincFail.state.phase, "resolved");
  assert.equal(coincFail.state.result.passed, false);
  coincFail.send({ type: "continue" });
  assert.deepEqual([coincFail.state.phase, coincFail.state.outcome, coincFail.state.altitude],
    ["complete", "failed", 800]);
  assert.equal(productionExpeditionOutcome(coincFail.state), "expedition-ended");

  // A terminal outcome determined before expiry finishes presentation even
  // when its visual completion lands after the overall deadline.
  const terminal = prodAttempt();
  prodOpenBase(terminal);
  prodOpenRidge(terminal, "a-plausible");
  prodDraftRidge(terminal, ["North1", "North2", "North3", "North4", "North5"]);
  lock(terminal);
  prodOpenSummit(terminal);
  draft(terminal, { kind: "finalFive", statements: ["S1", "S2", "S3"] });
  lock(terminal);
  terminal.send({ type: "continue" });
  assert.equal(terminal.state.phase, "visual");
  terminal.send({ type: "visualDone", id: terminal.state.request.id },
    terminal.state.expiresAt - terminal.time + 1000);
  assert.deepEqual([terminal.state.phase, terminal.state.outcome, terminal.state.altitude],
    ["complete", "succeeded", 5020]);
});

test("production overall expiry strictly before the Ridge deadline expires without scoring the draft", () => {
  const attempt = prodAttempt();
  const baseOpens = prodOpenBase(attempt);
  const expiresAt = baseOpens + 900_000;
  prodAnswer(attempt, "a-correct");
  assert.equal(attempt.state.altitude, 800);
  attempt.send({ type: "continue" });
  finishVisual(attempt);
  // Ridge opens late: its 60,000ms deadline lands strictly after expiry.
  attempt.send({ type: "choose", challenge: "synth-ridge-a" }, expiresAt - 30_000 - attempt.time);
  assert.equal(attempt.state.phase, "countdown");
  const opensAt = attempt.state.opensAt;
  assert.equal(opensAt, expiresAt - 27_000);
  attempt.send({ type: "tick" }, 3000);
  assert.equal(attempt.time, opensAt);
  assert.equal(attempt.state.deadline, opensAt + 60_000);
  assert.ok(attempt.state.deadline > expiresAt, "Ridge deadline is strictly after overall expiry");
  // A qualifying saved draft exists, but expiry arrives first.
  prodDraftRidge(attempt, ["North1", "North2", "North3", "North4", "North5"]);
  assert.deepEqual(attempt.state.draft.guesses, ["North1", "North2", "North3", "North4", "North5"]);
  attempt.send({ type: "tick" }, expiresAt - attempt.time);
  assert.equal(attempt.time, expiresAt);
  assert.deepEqual([attempt.state.phase, attempt.state.outcome, attempt.state.altitude],
    ["complete", "abandoned", 800]);
  assert.equal(attempt.state.results.length, 1);
  assert.equal(attempt.state.results[0].stage, "impossible");
  assert.equal(attempt.state.results[0].to, 800);
  assert.equal(productionExpeditionOutcome(attempt.state), "expedition-expired");
  // Repeated ticks, late Lock and late drafts cannot alter the outcome.
  const settledSaved = attempt.saved;
  attempt.send({ type: "tick" }, 1000);
  assert.equal(attempt.saved, settledSaved);
  assert.deepEqual(lock(attempt), []);
  assert.equal(attempt.saved, settledSaved);
  assert.deepEqual(prodDraftRidge(attempt, ["North6"]), []);
  assert.equal(attempt.saved, settledSaved);
  assert.equal(attempt.state.results.length, 1);
  // Journal restoration preserves the expired outcome and committed altitude.
  const restored = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
  assert.notEqual(restored, undefined);
  assert.deepEqual(restored.state, attempt.state);
});

test("production journals restore at every stage and legacy journals replay unchanged", () => {
  const attempt = prodAttempt();
  const restoreHere = () => {
    const restored = restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine);
    assert.notEqual(restored, undefined);
    assert.deepEqual(restored.state, attempt.state);
    assert.equal(restored.journal.rules, "production-1");
    return restored;
  };
  prodOpenBase(attempt);
  restoreHere();
  prodOpenRidge(attempt);
  prodDraftRidge(attempt, ["North1", "North2", "North3", "North4", "North5"]);
  restoreHere();
  lock(attempt);
  restoreHere();
  prodOpenSummit(attempt);
  draft(attempt, { kind: "finalFive", statements: ["S1"] });
  restoreHere();
  lock(attempt);
  const resolvedResults = attempt.state.results;
  restoreHere();
  assert.deepEqual(restoreRun(JSON.stringify(attempt.saved.journal), attempt.engine).state.results, resolvedResults);

  // Version pinning: the same Mountain under fixture rules neither restores
  // a production journal nor is restored by a production engine.
  const synth = syntheticMountain();
  const prodEngine = productionEngine(synth);
  const fixtureEngine = createEngineForTest(synth, fixtureRules, fixtureValidator);
  const fixtureAttempt = run(fixtureRules, fixtureEngine);
  fixtureAttempt.send({ type: "start", mode: "standard" });
  fixtureAttempt.send({ type: "choose", challenge: synth.stages.impossible[0].id });
  fixtureAttempt.send({ type: "tick" }, 3000);
  assert.equal(restoreRun(JSON.stringify(attempt.saved.journal), fixtureEngine), undefined);
  assert.equal(restoreRun(JSON.stringify(fixtureAttempt.saved.journal), prodEngine), undefined);
  assert.equal(restoreRun(JSON.stringify(fixtureAttempt.saved.journal), fixtureEngine).journal.rules, "fixture-rules-2");

  // Historical fixture and official Base journals still replay identically
  // under their own engines (full legacy coverage remains in the suite).
  const legacyFixture = run();
  openBase(legacyFixture);
  draft(legacyFixture, { kind: "impossible", option: "east" });
  lock(legacyFixture);
  assert.deepEqual(restoreRun(JSON.stringify(legacyFixture.saved.journal), legacyFixture.engine).state,
    legacyFixture.state);
  const official = officialRun();
  assert.deepEqual(restoreRun(JSON.stringify(official.attempt.saved.journal), official.attempt.engine).state,
    official.attempt.state);
  assert.equal(official.attempt.saved.journal.rules, "base-camp-2.1");
});

test("chainDraftOperation only rewrites observations targeting a pending link", () => {
  const { chainDraftOperation } = require("../components/use-daily-run.ts");
  const predecessor = { kind: "editGuess", id: "x", from: "Pine", to: "Oak", rev: "rev-pine", nextRev: "rev-oak", operationId: "op-1" };
  // Unrelated stale observation: neither the predecessor's visible value
  // nor its intended result, with a revision from outside the pending chain.
  const unrelated = chainDraftOperation([predecessor],
    { kind: "editGuess", id: "x", from: "Cedar", to: "Birch", rev: "rev-cedar-old" });
  assert.equal(unrelated.operation.from, "Cedar");
  assert.equal(unrelated.operation.rev, "rev-cedar-old");
  assert.equal(unrelated.dependsOn, "op-1");
  // Same visible value but a revision from two generations ago (ABA) must
  // not be silently upgraded to the successor revision either.
  const staleRev = chainDraftOperation([predecessor],
    { kind: "editGuess", id: "x", from: "Pine", to: "Birch", rev: "rev-two-generations-ago" });
  assert.equal(staleRev.operation.from, "Pine");
  assert.equal(staleRev.operation.rev, "rev-two-generations-ago");
  // Still-visible predecessor: legitimate rapid re-edit chains.
  const visible = chainDraftOperation([predecessor],
    { kind: "editGuess", id: "x", from: "Pine", to: "Birch", rev: "rev-pine" });
  assert.equal(visible.operation.from, "Oak");
  assert.equal(visible.operation.rev, "rev-oak");
  // Intended result captured with the visible row revision (the editor
  // shows the pending intention but the saved row still carries rev-pine).
  const intendedUi = chainDraftOperation([predecessor],
    { kind: "editGuess", id: "x", from: "Oak", to: "Birch", rev: "rev-pine" });
  assert.equal(intendedUi.operation.from, "Oak");
  assert.equal(intendedUi.operation.rev, "rev-oak");
  // Intended result captured with the successor revision also chains.
  const intendedRev = chainDraftOperation([predecessor],
    { kind: "removeGuess", id: "x", from: "Oak", rev: "rev-oak" });
  assert.equal(intendedRev.operation.from, "Oak");
  assert.equal(intendedRev.operation.rev, "rev-oak");
  // A third rapid edit targeting the second link's intended result, with
  // the root revision the editor still displays, chains to the latest link.
  const second = { kind: "editGuess", id: "x", from: "Oak", to: "Birch", rev: "rev-oak", nextRev: "rev-birch", operationId: "op-2" };
  const third = chainDraftOperation([predecessor, second],
    { kind: "editGuess", id: "x", from: "Birch", to: "Hazel", rev: "rev-pine" });
  assert.equal(third.operation.from, "Birch");
  assert.equal(third.operation.rev, "rev-birch");
  assert.equal(third.dependsOn, "op-2");
  // Cross-row operations are never rewritten by another row's intentions.
  const crossRow = chainDraftOperation([predecessor],
    { kind: "editGuess", id: "y", from: "Alder", to: "Hazel", rev: "rev-alder" });
  assert.equal(crossRow.operation.from, "Alder");
  assert.equal(crossRow.operation.rev, "rev-alder");
  assert.equal(crossRow.dependsOn, undefined);
});

test("coordinator declines unrelated stale queued edits but preserves valid rapid chains", () => {
  const { Module } = require("node:module");
  const { transactRun } = require("../components/use-daily-run.ts");
  const attempt = run(); openRecall(attempt);
  draft(attempt, { kind: "recall", guesses: ["Pine"] });
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  writeRun(storage, attempt.engine, attempt.saved);
  const rowId = attempt.saved.journal.ridge.rows[0].id;
  const file = require.resolve("../components/use-daily-run.ts");
  const panel = new Module(file, module);
  const load = Module.createRequire(file);
  const states = [], refs = [];
  let cursor = 0, ref = 0;
  const fakeReact = {
    useState(initial) {
      const i = cursor++;
      if (!(i in states)) states[i] = typeof initial === "function" ? initial() : initial;
      return [states[i], (next) => { states[i] = typeof next === "function" ? next(states[i]) : next; }];
    },
    useRef(initial) { const i = ref++; return refs[i] ??= { current: initial }; },
    useCallback(fn) { return fn; },
    useEffect() {},
  };
  panel.require = (name) => name === "react" ? fakeReact : load(name);
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  const queue = [];
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
    locks: { request: (key, commit) => { queue.push(commit); return Promise.resolve(); } },
  } });
  globalThis.localStorage = storage;
  const realDateNow = Date.now;
  Date.now = () => attempt.time;
  const drain = () => { while (queue.length) queue.shift()(); };
  const stored = () => readRun(storage, attempt.engine);
  const storedRev = () => stored().journal.ridge.rows[0].rev;
  try {
    const { useDailyRun } = panel.exports;
    const api = useDailyRun(attempt.engine);
    const edit = (from, to, rev) => ({ type: "draftOp", challenge: "permits",
      operation: { kind: "editGuess", id: rowId, from, to, rev } });
    // Finding A reproduction: a queued edit whose observation (Cedar at an
    // old revision) matches neither the pending predecessor's visible Pine
    // nor its intended Oak must decline, not be rewritten onto Oak.
    api.send(edit("Pine", "Oak", storedRev()));
    api.send(edit("Cedar", "Birch", "rev-cedar-old"));
    assert.equal(queue.length, 2);
    drain();
    assert.deepEqual(stored().state.draft.guesses, ["Oak"]);
    // Same visible value with a two-generations-old revision (ABA) declines.
    api.send(edit("Oak", "Maple", storedRev()));
    api.send(edit("Oak", "Hazel", "rev-two-generations-ago"));
    drain();
    assert.deepEqual(stored().state.draft.guesses, ["Maple"]);
    // Valid still-visible rapid chain still applies both edits in order:
    // the second edit captures the still-visible Maple and its revision.
    const revMaple = storedRev();
    api.send(edit("Maple", "Rowan", revMaple));
    api.send(edit("Maple", "Hazel", revMaple));
    drain();
    assert.deepEqual(stored().state.draft.guesses, ["Hazel"]);
    // Intended-result chain: the editor shows the pending Juniper but the
    // saved row revision is still the predecessor's, and that still chains.
    const revHazel = storedRev();
    api.send(edit("Hazel", "Juniper", revHazel));
    api.send(edit("Juniper", "Birch", revHazel));
    drain();
    assert.deepEqual(stored().state.draft.guesses, ["Birch"]);
    // A validly chained dependent still declines when its predecessor does:
    // a remote tab edits Birch -> Maple first.
    const remote = transactRun(attempt.engine, storage, stored(),
      { type: "draftOp", challenge: "permits", operation: { kind: "editGuess", id: rowId, from: "Birch", to: "Maple", rev: storedRev() } },
      attempt.time);
    assert.equal(remote.outcome, "accepted");
    const revBirch = remote.saved.journal.ridge.rows[0].rev;
    void revBirch;
    api.send(edit("Birch", "Oak", "rev-birch-old"));
    api.send(edit("Birch", "Hazel", "rev-birch-old"));
    drain();
    assert.deepEqual(stored().state.draft.guesses, ["Maple"]);
  } finally {
    Date.now = realDateNow;
    delete globalThis.localStorage;
    if (navigatorDescriptor) Object.defineProperty(globalThis, "navigator", navigatorDescriptor);
  }
});

// --- Task 003: editorial validation and UTC publication (D05/D06) ---

const { decodeEdition, validateEdition, validateManifest, validateAgainstBaseline, summarizeSchedule } =
  require("../game/editorial.ts");
const { publishedEdition, publicationWindow } = require("../game/published-content.ts");

function editorialSource(label) {
  return { label, url: "https://www.example.com/reference", snapshot: "2026-01-01",
    accessedAt: "2026-01-15", publishedAt: "2025-06-01" };
}
function validEdition(overrides = {}) {
  const recall = (id, category, prefix) => ({ kind: "recall", id, category,
    prompt: `Name entries in the ${category} register.`, format: "bounded", scope: `The complete ${category} register.`,
    sources: [editorialSource(`${category} register`)],
    answers: Array.from({ length: 16 }, (_, i) => ({ id: `${id}-a${i + 1}`, text: `${prefix}${i + 1}`,
      aliases: i === 0 ? [`Mount ${prefix}1`] : [] })) });
  const edition = {
    date: "2030-01-01", version: "1.0.0", rulesVersion: "production-1", status: "approved",
    approvedAt: "2026-12-01T00:00:00.000Z", approvedBy: "editor-1", current: true, reserve: false,
    difficultyBand: "general",
    stages: {
      impossible: [
        { kind: "impossible", id: "base-a", category: "Geography", prompt: "Which city is the capital of France?",
          sources: [editorialSource("Geography reference")],
          options: [
            { id: "paris", text: "Paris", classification: "correct", explanation: "Paris is the capital of France." },
            { id: "brussels", text: "Brussels", classification: "plausibleWrong", explanation: "Brussels is the capital of Belgium." },
            { id: "moon", text: "The Moon", classification: "impossible", explanation: "The Moon is not a city." },
          ] },
        { kind: "impossible", id: "base-b", category: "Science", prompt: "Which gas do plants absorb for photosynthesis?",
          sources: [editorialSource("Science reference")],
          options: [
            { id: "co2", text: "Carbon dioxide", classification: "correct", explanation: "Plants absorb carbon dioxide." },
            { id: "oxygen", text: "Oxygen", classification: "plausibleWrong", explanation: "Oxygen is released, not absorbed for photosynthesis." },
            { id: "sound", text: "Sound", classification: "impossible", explanation: "Sound is a wave, not a gas." },
          ] },
      ],
      recall: [recall("ridge-a", "Alpha register", "Alpha"), recall("ridge-b", "Beta register", "Beta")],
      finalFive: { kind: "finalFive", id: "summit", category: "Summit register", prompt: "Select the five true statements.",
        sources: [editorialSource("Summit register")],
        statements: Array.from({ length: 10 }, (_, i) => ({ id: `S${i + 1}`,
          text: `Register statement ${i + 1} is recorded.`, true: i < 5,
          explanation: `Explanation for statement ${i + 1}.` })) },
    },
  };
  return { ...edition, ...overrides };
}
function editionCodes(diagnostics) { return new Set(diagnostics.map((d) => d.code)); }
function dayAfter(dateStr, days) {
  return new Date(Date.parse(`${dateStr}T00:00:00.000Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

test("editorial decode separates shape errors from invariants and accepts a valid edition", () => {
  const decoded = decodeEdition(validEdition());
  assert.deepEqual(decoded.diagnostics, []);
  assert.notEqual(decoded.edition, undefined);
  assert.deepEqual(validateEdition(decoded.edition), []);
  const shapeCases = [
    [[], "invalid-type"],
    [(raw) => { raw.stages = []; }, "invalid-type"],
    [(raw) => { delete raw.stages.recall[0].answers; }, "invalid-type"],
    [(raw) => { raw.stages.recall[0].answers = {}; }, "invalid-type"],
    [(raw) => { raw.status = "pending"; }, "invalid-status"],
    [(raw) => { raw.approvedAt = 42; }, "invalid-type"],
    [(raw) => { raw.stages.impossible[0].options[0].classification = "maybe"; }, "invalid-classification"],
    [(raw) => { raw.stages.impossible[0].prompt = "x".repeat(501); }, "field-too-long"],
  ];
  for (const [mutate, code] of shapeCases) {
    const raw = typeof mutate === "function" ? validEdition() : mutate;
    if (typeof mutate === "function") mutate(raw);
    const result = decodeEdition(raw);
    assert.equal(result.edition, undefined, code);
    assert.ok(editionCodes(result.diagnostics).has(code), `${code} in ${[...editionCodes(result.diagnostics)].join(",")}`);
    const diag = result.diagnostics.find((d) => d.code === code);
    assert.ok(diag.field && diag.message, code);
  }
});

test("editorial invariants reject invalid dates, structure, aliases, sources and placeholders", () => {
  const cases = [
    [(e) => { e.date = "2030-02-30"; }, "invalid-date"],
    [(e) => { e.date = "06/15/2030"; }, "invalid-date"],
    [(e) => { e.version = ""; }, "invalid-version"],
    [(e) => { e.rulesVersion = "fixture-rules-2"; }, "unsupported-rules-version"],
    [(e) => { e.approvedBy = null; }, "missing-approval"],
    [(e) => { e.approvedBy = "editor@example.com"; }, "missing-approval"],
    [(e) => { e.approvedAt = null; }, "missing-approval"],
    [(e) => { e.stages.recall[0].id = e.stages.impossible[0].id; }, "duplicate-challenge-id"],
    [(e) => { e.stages.recall[1].category = e.stages.recall[0].category; }, "duplicate-category"],
    [(e) => { e.stages.impossible.pop(); }, "invalid-stage-count"],
    [(e) => { e.stages.impossible[0].options[0].id = e.stages.impossible[0].options[1].id; }, "duplicate-option-id"],
    [(e) => { e.stages.impossible[0].options[2].classification = "correct"; }, "invalid-classifications"],
    [(e) => { e.stages.recall[0].answers = e.stages.recall[0].answers.slice(0, 14); }, "insufficient-recall-pool"],
    [(e) => { e.stages.recall[0].answers[1].text = e.stages.recall[0].answers[0].text; }, "alias-collision"],
    [(e) => { e.stages.recall[0].answers[0].aliases = ["Alpha1"]; }, "redundant-alias"],
    [(e) => { e.stages.recall[0].answers[1].aliases = ["Alpha1"]; }, "alias-collision"],
    [(e) => { e.stages.recall[0].answers[10].aliases = ["Alpha1"]; }, "alias-collision"],
    [(e) => { e.stages.recall[0].answers[0].text = "\u2060Alpha1"; }, "invalid-answer-key"],
    [(e) => { delete e.stages.recall[0].scope; }, "missing-scope"],
    [(e) => { e.stages.recall[0].format = "ranked"; }, "missing-ranked-metadata"],
    [(e) => { e.stages.finalFive.statements.pop(); }, "invalid-statement-count"],
    [(e) => { e.stages.finalFive.statements[0].true = false; }, "invalid-truth-count"],
    [(e) => { e.stages.finalFive.statements[1].id = e.stages.finalFive.statements[0].id; }, "duplicate-statement-id"],
    [(e) => { e.stages.impossible[0].sources = []; }, "missing-sources"],
    [(e) => { e.stages.impossible[0].sources[0].url = "http://www.example.com/x"; }, "invalid-source-url"],
    [(e) => { delete e.stages.impossible[0].sources[0].url; }, "missing-source-url"],
    [(e) => { delete e.stages.impossible[0].sources[0].accessedAt; }, "missing-source-access-date"],
    [(e) => { e.stages.impossible[0].prompt += " TODO"; }, "placeholder-content"],
  ];
  for (const [mutate, code] of cases) {
    const edition = validEdition();
    mutate(edition);
    const codes = editionCodes(validateEdition(edition));
    assert.ok(codes.has(code), `${code} in ${[...codes].join(",")}`);
    const diag = validateEdition(edition).find((d) => d.code === code);
    assert.equal(diag.severity, "error", code);
    assert.ok(diag.field && diag.message, code);
  }
});

test("editorial manifest lifecycle: duplicate keys, current selection, immutability and corrections", () => {
  const base = validEdition();
  const duplicate = validateManifest([base, validEdition()], { inventoryCheck: false });
  assert.ok(editionCodes(duplicate.diagnostics).has("duplicate-edition-key"));

  const newer = validEdition({ version: "1.0.1" });
  const multiple = validateManifest([base, newer], { inventoryCheck: false });
  assert.ok(editionCodes(multiple.diagnostics).has("multiple-current-editions"));

  const mutated = validEdition();
  mutated.stages.impossible[0].prompt = "A changed question under the same version?";
  const immutable = validateAgainstBaseline([decodeEdition(mutated).edition], [decodeEdition(validEdition()).edition]);
  assert.ok(editionCodes(immutable).has("immutable-version-changed"));
  const corrected = validEdition({ version: "1.0.1", current: false });
  corrected.stages.impossible[0].prompt = "A corrected question with renewed approval?";
  assert.ok(!editionCodes(validateAgainstBaseline([corrected], [base])).has("immutable-version-changed"));

  const viaManifest = validateManifest([mutated], { baseline: [validEdition()], inventoryCheck: false });
  assert.ok(editionCodes(viaManifest.diagnostics).has("immutable-version-changed"));

  const noCurrent = validEdition({ current: false });
  const review = validateManifest([noCurrent], { inventoryCheck: false }).diagnostics;
  assert.ok(review.some((d) => d.code === "no-current-edition" && d.severity === "review"));
});

test("editorial cooldown compares content not IDs, allows exactly 180 days, and flags overlap as review", () => {
  const renameIds = (edition, suffix) => {
    for (const q of [...edition.stages.impossible, ...edition.stages.recall]) {
      q.id += suffix;
      for (const o of q.options ?? []) o.id += suffix;
      for (const a of q.answers ?? []) a.id += suffix;
    }
    edition.stages.finalFive.id += suffix;
    for (const s of edition.stages.finalFive.statements) s.id += suffix;
    return edition;
  };
  const first = validEdition({ date: "2030-01-01" });
  const tenDays = renameIds(validEdition({ date: dayAfter("2030-01-01", 10) }), "-b");
  const cooldown = validateManifest([first, tenDays], { inventoryCheck: false });
  assert.ok(editionCodes(cooldown.diagnostics).has("cooldown-violation"));

  const at180 = renameIds(validEdition({ date: dayAfter("2030-01-01", 180) }), "-c");
  const allowed = validateManifest([first, at180], { inventoryCheck: false });
  assert.ok(!editionCodes(allowed.diagnostics).has("cooldown-violation"));

  const correction = validEdition({ version: "1.0.1", current: false });
  const sameDate = validateManifest([first, correction], { inventoryCheck: false });
  assert.ok(!editionCodes(sameDate.diagnostics).has("cooldown-violation"));

  const overlapping = validEdition({ date: dayAfter("2030-01-01", 200) });
  overlapping.stages.recall[0].prompt = "A differently worded register question.";
  const overlap = validateManifest([first, overlapping], { inventoryCheck: false });
  assert.ok(overlap.diagnostics.some((d) => d.code === "overlapping-recall-answers" && d.severity === "review"));
  assert.ok(!editionCodes(overlap.diagnostics).has("cooldown-violation"));
});

test("UTC publication window and immutable lookup return only eligible editions", () => {
  const now = new Date("2030-06-15T12:00:00.000Z");
  assert.deepEqual(publicationWindow(now), { today: "2030-06-15", previousDay: "2030-06-14" });
  assert.deepEqual(publicationWindow(new Date("2030-06-15T00:00:00.000Z")), { today: "2030-06-15", previousDay: "2030-06-14" });
  assert.deepEqual(publicationWindow(new Date("2030-06-15T23:59:59.999Z")), { today: "2030-06-15", previousDay: "2030-06-14" });
  assert.deepEqual(publicationWindow(new Date("2030-01-01T00:00:00.000Z")), { today: "2030-01-01", previousDay: "2029-12-31" });

  // Distinct prompts per date keep the manifest cooldown-clean; same-date
  // versions share a prompt (corrections are exempt from cooldown).
  const varyPrompts = (edition, tag) => {
    for (const q of [...edition.stages.impossible, ...edition.stages.recall]) q.prompt += ` ${tag}`;
    edition.stages.finalFive.prompt += ` ${tag}`;
    return edition;
  };
  const todayEdition = varyPrompts(validEdition({ date: "2030-06-15" }), "today");
  const yesterdayPrev = varyPrompts(validEdition({ date: "2030-06-14", version: "1.0.0", current: false }), "yesterday");
  const yesterdayCurrent = varyPrompts(validEdition({ date: "2030-06-14", version: "1.0.1" }), "yesterday");
  const future = varyPrompts(validEdition({ date: "2030-06-16" }), "future");
  const twoDaysAgo = varyPrompts(validEdition({ date: "2030-06-13" }), "earlier");
  const manifest = [todayEdition, yesterdayPrev, yesterdayCurrent, future, twoDaysAgo];

  const today = publishedEdition("2030-06-15", now, undefined, manifest);
  assert.equal(today.id, "mountain-2030-06-15");
  assert.equal(today.seed, "dailypeak-v1/2030-06-15");
  assert.equal(today.version, "1.0.0");
  assert.deepEqual(validateMountain(today), []);
  assert.deepEqual(publishedEdition("2030-06-15", now, undefined, manifest), today);
  assert.equal(publishedEdition("2030-06-16", now, undefined, manifest), null);
  assert.equal(publishedEdition("2030-06-14", now, undefined, manifest).version, "1.0.1");
  assert.equal(publishedEdition("2030-06-14", now, "1.0.0", manifest).version, "1.0.0");
  assert.equal(publishedEdition("2030-06-13", now, undefined, manifest), null);
  assert.equal(publishedEdition("2030-02-30", now, undefined, manifest), null);
  assert.equal(publishedEdition("15/06/2030", now, undefined, manifest), null);
  assert.equal(publishedEdition("2030-06-15", now, "9.9.9", manifest), null);

  const draftOnly = validEdition({ date: "2030-06-15", status: "draft", approvedAt: null, approvedBy: null });
  assert.equal(publishedEdition("2030-06-15", now, undefined, [draftOnly]), null);
  assert.equal(publishedEdition("2030-06-15", now, undefined, [validEdition({ date: "2030-06-15", status: "withdrawn" })]), null);
  assert.equal(publishedEdition("2030-06-15", now, undefined, [validEdition({ date: "2030-06-15", reserve: true })]), null);
  const unsupported = validEdition({ date: "2030-06-15", rulesVersion: "fixture-rules-2" });
  assert.equal(publishedEdition("2030-06-15", now, undefined, [unsupported]), null);
  const thinPool = validEdition({ date: "2030-06-15" });
  thinPool.stages.recall[0].answers = thinPool.stages.recall[0].answers.slice(0, 14);
  assert.equal(publishedEdition("2030-06-15", now, undefined, [thinPool]), null);
  assert.equal(publishedEdition("2030-06-15", now, undefined, []), null);
});

test("editorial schedule summary, empty manifest and CLI modes", () => {
  assert.deepEqual(validateManifest([]).diagnostics, []);
  const summary = summarizeSchedule([
    decodeEdition(validEdition({ date: "2030-01-01" })).edition,
    decodeEdition(validEdition({ date: "2030-01-03" })).edition,
    decodeEdition(validEdition({ date: "2030-02-01", version: "9.0.0", reserve: true })).edition,
  ]);
  assert.deepEqual(summary.scheduledDates, ["2030-01-01", "2030-01-03"]);
  assert.deepEqual(summary.gaps, ["2030-01-02"]);
  assert.equal(summary.reserveCount, 1);

  const { spawnSync } = require("node:child_process");
  const os = require("node:os");
  const path = require("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dailypeak-editorial-"));
  const script = path.join(__dirname, "..", "scripts", "validate-content.cjs");
  const runCli = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

  const malformed = path.join(dir, "broken.json");
  fs.writeFileSync(malformed, "{not json");
  const malformedRun = runCli(malformed);
  assert.equal(malformedRun.status, 1);
  assert.match(malformedRun.stderr + malformedRun.stdout, /malformed JSON/);

  const draftManifest = path.join(dir, "drafts.json");
  fs.writeFileSync(draftManifest, JSON.stringify([validEdition({ status: "draft", approvedAt: null, approvedBy: null, current: false })]));
  const reportOnly = runCli(draftManifest);
  assert.equal(reportOnly.status, 0, reportOnly.stdout + reportOnly.stderr);
  assert.match(reportOnly.stdout, /2030-01-01@1\.0\.0/);
  const strict = runCli(draftManifest, "--strict");
  assert.equal(strict.status, 1);
  assert.match(strict.stdout, /unapproved-edition/);
});

test("private and synthetic content stay outside client data paths", () => {
  const publishedSource = fs.readFileSync(require.resolve("../game/published-content.ts"), "utf8");
  assert.match(publishedSource, /node:fs/);
  assert.doesNotMatch(publishedSource, /use client/);
  for (const file of ["daily-game.tsx", "base-camp-game.tsx", "daily-shell.tsx", "daily-mountain-scene.tsx"]) {
    const source = fs.readFileSync(require.resolve(`../components/${file}`), "utf8");
    assert.doesNotMatch(source, /published-content|game\/editorial/, file);
  }
  const samples = JSON.parse(fs.readFileSync(require.resolve("../content/sample-editions.json"), "utf8"));
  const sentinel = samples[0].stages.recall[0].answers[0].text;
  assert.equal(sentinel, "QuixoticVessel42");
  assert.doesNotMatch(publishedSource, /QuixoticVessel42/);
  const sampleResult = validateManifest(samples, { inventoryCheck: false });
  assert.ok(!sampleResult.diagnostics.some((d) => d.severity === "error"),
    JSON.stringify(sampleResult.diagnostics));
  assert.ok(sampleResult.editions.every((e) => e.status === "draft"));
  assert.deepEqual(JSON.parse(fs.readFileSync(require.resolve("../content/published-editions.json"), "utf8")), []);
});

test("editorial lifecycle: supersession and withdrawal pass baseline checks, mutation and deletion do not", () => {
  const now = new Date("2030-06-15T12:00:00.000Z");
  const v1 = validEdition({ date: "2030-06-15", version: "1.0.0", current: true });
  const v1Superseded = structuredClone(v1);
  v1Superseded.current = false;
  const v2 = validEdition({ date: "2030-06-15", version: "1.0.1", current: true, approvedAt: "2026-12-02T00:00:00.000Z" });
  v2.stages.impossible[0].prompt = "Which city is the capital of France, corrected wording?";

  // Supersession: v1 preserved but no longer current, v2 current — strict
  // validation against the v1 baseline passes and publication resolves v2
  // by default while v1 stays recoverable by explicit version.
  const superseded = validateManifest([v1Superseded, v2], { baseline: [v1], inventoryCheck: false });
  assert.deepEqual(superseded.diagnostics.filter((d) => d.severity === "error"), []);
  assert.equal(publishedEdition("2030-06-15", now, undefined, [v1Superseded, v2]).version, "1.0.1");
  assert.equal(publishedEdition("2030-06-15", now, "1.0.0", [v1Superseded, v2]).version, "1.0.0");

  // Withdrawal of the current version is a permitted lifecycle transition.
  const v2Withdrawn = structuredClone(v2);
  v2Withdrawn.status = "withdrawn";
  v2Withdrawn.current = false;
  const withdrawn = validateManifest([v1Superseded, v2Withdrawn], { baseline: [v1Superseded, v2], inventoryCheck: false });
  assert.deepEqual(withdrawn.diagnostics.filter((d) => d.severity === "error"), []);
  assert.equal(publishedEdition("2030-06-15", now, undefined, [v1Superseded, v2Withdrawn]), null);
  assert.equal(publishedEdition("2030-06-15", now, "1.0.1", [v1Superseded, v2Withdrawn]), null);
  assert.equal(publishedEdition("2030-06-15", now, "1.0.0", [v1Superseded, v2Withdrawn]).version, "1.0.0");

  // Unauthorized content mutation under the same version is rejected and
  // the diagnostic identifies the exact version.
  const mutated = structuredClone(v2);
  mutated.stages.impossible[0].prompt = "An unauthorized rewrite under the same version?";
  const mutation = validateManifest([v1Superseded, mutated], { baseline: [v1, v2], inventoryCheck: false });
  const mutationDiag = mutation.diagnostics.find((d) => d.code === "immutable-version-changed");
  assert.ok(mutationDiag);
  assert.equal(mutationDiag.version, "1.0.1");
  assert.equal(mutationDiag.edition, "2030-06-15");

  // Deleting an approved baseline version is detected (baseline-driven).
  const deletion = validateManifest([v2], { baseline: [v1], inventoryCheck: false });
  assert.ok(deletion.diagnostics.some((d) => d.code === "deleted-version" && d.version === "1.0.0"));

  // Reverting an approved version to draft is an invalid transition, and a
  // correction version without renewed approval fails missing-approval.
  const reverted = structuredClone(v1);
  reverted.status = "draft";
  const transition = validateAgainstBaseline(
    [decodeEdition(reverted).edition], [decodeEdition(v1).edition]);
  assert.ok(editionCodes(transition).has("invalid-lifecycle-transition"));
  const unapprovedCorrection = structuredClone(v2);
  unapprovedCorrection.approvedAt = null;
  unapprovedCorrection.approvedBy = null;
  assert.ok(editionCodes(validateEdition(unapprovedCorrection)).has("missing-approval"));
});

test("runtime publication enforces manifest invariants for the requested date", () => {
  const now = new Date("2030-06-15T12:00:00.000Z");
  const vary = (edition, tag) => {
    for (const q of [...edition.stages.impossible, ...edition.stages.recall]) q.prompt += ` ${tag}`;
    edition.stages.finalFive.prompt += ` ${tag}`;
    return edition;
  };
  // Duplicate publication key: both records individually valid, one current.
  const dupCurrent = validEdition({ date: "2030-06-15", version: "1.0.0", current: true });
  const dupOther = validEdition({ date: "2030-06-15", version: "1.0.0", current: false });
  const dupManifest = [dupCurrent, dupOther];
  assert.ok(editionCodes(validateManifest(dupManifest, { inventoryCheck: false }).diagnostics).has("duplicate-edition-key"));
  assert.equal(publishedEdition("2030-06-15", now, undefined, dupManifest), null);
  assert.equal(publishedEdition("2030-06-15", now, "1.0.0", dupManifest), null);

  // Multiple currents for one date block default lookup.
  const secondCurrent = vary(validEdition({ date: "2030-06-15", version: "1.0.1" }), "second");
  assert.equal(publishedEdition("2030-06-15", now, undefined, [dupCurrent, secondCurrent]), null);

  // A cooldown violation attributed to today blocks serving today.
  const earlier = vary(validEdition({ date: "2030-06-05" }), "earlier");
  const todayCopy = validEdition({ date: "2030-06-15" });
  todayCopy.stages.impossible.forEach((q, i) => { q.prompt = earlier.stages.impossible[i].prompt; });
  todayCopy.stages.recall.forEach((q, i) => { q.prompt = earlier.stages.recall[i].prompt; });
  todayCopy.stages.finalFive.prompt = earlier.stages.finalFive.prompt;
  assert.ok(editionCodes(validateManifest([earlier, todayCopy], { inventoryCheck: false }).diagnostics).has("cooldown-violation"));
  assert.equal(publishedEdition("2030-06-15", now, undefined, [earlier, todayCopy]), null);

  // A malformed record for the requested date blocks it even beside a valid current.
  const broken = validEdition({ date: "2030-06-15", version: "2.0.0", current: false });
  broken.stages.finalFive.statements = broken.stages.finalFive.statements.slice(0, 9);
  assert.equal(publishedEdition("2030-06-15", now, undefined, [dupCurrent, broken]), null);
});

test("unscheduled reserves validate fully but can never become publicly eligible until assigned", () => {
  const now = new Date("2030-06-15T12:00:00.000Z");
  const reserve = validEdition({ date: null, reserve: true, current: false });
  const decoded = decodeEdition(reserve);
  assert.deepEqual(decoded.diagnostics, []);
  assert.equal(decoded.edition.date, null);
  assert.deepEqual(validateEdition(decoded.edition), []);
  assert.equal(publishedEdition("2030-06-15", now, undefined, [reserve]), null);
  assert.equal(publishedEdition("2030-06-15", now, "1.0.0", [reserve]), null);
  // A reserve carrying a date, and a non-reserve without one, are both invalid.
  assert.ok(editionCodes(validateEdition(validEdition({ date: "2030-06-15", reserve: true }))).has("reserve-has-date"));
  assert.equal(decodeEdition(validEdition({ date: null, reserve: false })).edition, undefined);
  assert.ok(editionCodes(validateEdition(validEdition({ date: "2030-06-15", reserve: true, current: true })))
    .has("invalid-lifecycle-transition"));
  // Manual assignment: new dated non-reserve version with renewed approval.
  const assigned = structuredClone(reserve);
  assigned.date = "2030-06-15";
  assigned.reserve = false;
  assigned.version = "1.0.1";
  assigned.current = true;
  assigned.approvedAt = "2026-12-10T00:00:00.000Z";
  const assignedManifest = validateManifest([assigned], { inventoryCheck: false });
  assert.deepEqual(assignedManifest.diagnostics.filter((d) => d.severity === "error"), []);
  assert.equal(publishedEdition("2030-06-15", now, undefined, [assigned]).version, "1.0.1");
  const summary = summarizeSchedule([decoded.edition]);
  assert.equal(summary.reserveCount, 1);
  assert.deepEqual(summary.scheduledDates, []);
});

test("schedule coverage counts only dates with an eligible current edition", () => {
  const decode = (e) => decodeEdition(e).edition;
  const editions = [
    decode(validEdition({ date: "2030-01-01", version: "1.0.0", current: false })),
    decode(validEdition({ date: "2030-01-01", version: "1.0.1", current: true })),
    decode(validEdition({ date: "2030-01-02", version: "1.0.0", current: false })),
    decode(validEdition({ date: "2030-01-03", version: "1.0.0", current: false, status: "withdrawn" })),
  ];
  const summary = summarizeSchedule(editions);
  assert.deepEqual(summary.scheduledDates, ["2030-01-01"]);
  assert.deepEqual(summary.gaps, []);
  assert.equal(summary.approvedCount, 3);
  assert.deepEqual(summarizeSchedule([]), { scheduledDates: [], gaps: [], approvedCount: 0, reserveCount: 0, draftCount: 0 });
});

test("CLI diagnostics identify the exact date and version", () => {
  const { spawnSync } = require("node:child_process");
  const os = require("node:os");
  const path = require("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dailypeak-editorial-ver-"));
  const v1 = validEdition({ date: "2030-06-15", version: "1.0.0", current: false });
  const v2 = validEdition({ date: "2030-06-15", version: "1.0.1", current: true });
  v2.stages.finalFive.statements[0].true = false;
  const file = path.join(dir, "versions.json");
  fs.writeFileSync(file, JSON.stringify([v1, v2]));
  const run = spawnSync(process.execPath, [path.join(__dirname, "..", "scripts", "validate-content.cjs"), file], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /EDITION 2030-06-15@1\.0\.0 .* errors=0/);
  assert.match(run.stdout, /EDITION 2030-06-15@1\.0\.1 .* errors=1/);
  assert.match(run.stdout, /\[2030-06-15@1\.0\.1[^\]]*\][^\n]*invalid-truth-count/);
});

test("manifest-wide blocking errors prevent runtime publication, unrelated-date errors do not", () => {
  const now = new Date("2030-06-15T12:00:00.000Z");
  const todayEdition = validEdition({ date: "2030-06-15", version: "1.0.0", current: true });
  todayEdition.stages.impossible[0].prompt += " today-unique";
  todayEdition.stages.recall.forEach((q) => { q.prompt += " today-unique"; });
  todayEdition.stages.finalFive.prompt += " today-unique";

  // Collection-too-large is manifest-wide (no edition attribution): the
  // strict CLI rejects the manifest, and runtime lookup must refuse both
  // default and explicit-version requests despite a valid today edition.
  const filler = Array.from({ length: 400 }, (_, i) => {
    const draft = validEdition({ date: "2030-06-15", version: `filler-${i}`, current: false, status: "draft", approvedAt: null, approvedBy: null });
    draft.stages.impossible[0].prompt += ` filler-${i}`;
    draft.stages.recall.forEach((q) => { q.prompt += ` filler-${i}`; });
    draft.stages.finalFive.prompt += ` filler-${i}`;
    return draft;
  });
  const oversized = [todayEdition, ...filler];
  assert.ok(validateManifest(oversized, { inventoryCheck: false }).diagnostics
    .some((d) => d.code === "collection-too-large" && d.severity === "error" && d.edition === undefined));
  assert.equal(publishedEdition("2030-06-15", now, undefined, oversized), null);
  assert.equal(publishedEdition("2030-06-15", now, "1.0.0", oversized), null);

  // A malformed record with no reliably attributable valid date blocks too.
  const withBroken = [todayEdition, { nope: true }];
  assert.equal(publishedEdition("2030-06-15", now, undefined, withBroken), null);
  assert.equal(publishedEdition("2030-06-15", now, "1.0.0", withBroken), null);

  // A blocking error reliably attributed only to an unrelated valid date
  // does not prevent serving the otherwise valid requested edition.
  const brokenOtherDate = validEdition({ date: "2030-06-10", version: "1.0.0", current: false });
  brokenOtherDate.stages.finalFive.statements[0].true = false;
  brokenOtherDate.stages.impossible.forEach((q) => { q.prompt += " other-date"; });
  brokenOtherDate.stages.recall.forEach((q) => { q.prompt += " other-date"; });
  brokenOtherDate.stages.finalFive.prompt += " other-date";
  const mixed = [todayEdition, brokenOtherDate];
  assert.ok(validateManifest(mixed, { inventoryCheck: false }).diagnostics
    .some((d) => d.code === "invalid-truth-count" && d.edition === "2030-06-10"));
  const served = publishedEdition("2030-06-15", now, undefined, mixed);
  assert.equal(served.version, "1.0.0");
  assert.equal(publishedEdition("2030-06-15", now, "1.0.0", mixed).version, "1.0.0");

  // Valid current and previous-version recovery lookup remain unchanged.
  const yesterdayPrev = validEdition({ date: "2030-06-14", version: "1.0.0", current: false });
  const yesterdayCurrent = validEdition({ date: "2030-06-14", version: "1.0.1", current: true });
  for (const q of [...yesterdayPrev.stages.impossible, ...yesterdayPrev.stages.recall]) q.prompt += " yesterday";
  yesterdayPrev.stages.finalFive.prompt += " yesterday";
  const yesterdayCurrentCopy = structuredClone(yesterdayPrev);
  yesterdayCurrentCopy.version = "1.0.1";
  yesterdayCurrentCopy.current = true;
  void yesterdayCurrent;
  const recoveryManifest = [yesterdayPrev, yesterdayCurrentCopy];
  assert.equal(publishedEdition("2030-06-14", now, undefined, recoveryManifest).version, "1.0.1");
  assert.equal(publishedEdition("2030-06-14", now, "1.0.0", recoveryManifest).version, "1.0.0");
});

test("official entry selection resolves previous, current, legacy and pinned-version runs", () => {
  const { Module } = require("node:module");
  const { baseCampMountain } = require("../game/base-camp-content.ts");
  const { baseCampEngine } = require("../game/base-camp.ts");
  const file = require.resolve("../components/official-daily-entry.tsx");
  const panel = new Module(file, module);
  const load = Module.createRequire(file);
  panel.require = (name) =>
    ["./daily-game", "./base-camp-game", "./daily-shell", "./daily-mountain-scene"].includes(name) ? {} : load(name);
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, file);
  const { selectOfficialEntry } = panel.exports;
  assert.equal(typeof selectOfficialEntry, "function");

  const todayMountain = syntheticMountain();
  const yesterdayIdentity = dailyIdentity(new Date("2026-12-19T00:00:00.000Z"));
  const yesterdayMountain = { ...syntheticMountain(), ...yesterdayIdentity };
  const v1Mountain = { ...todayMountain, version: "synthetic-v1" };
  const v2Mountain = { ...todayMountain, version: "synthetic-v2" };
  const legacyToday = baseCampMountain(new Date("2026-12-20T00:00:00.000Z"));
  const legacyYesterday = baseCampMountain(new Date("2026-12-19T00:00:00.000Z"));
  const payload = (todayList, yesterdayList) => ({
    today: todayList, yesterday: yesterdayList,
    legacyToday, legacyYesterday,
  });
  const prodPayload = (mountain, current = true) => ({ mountain, current });
  const applySeq = (engine, steps) => {
    let saved = emptyRun(engine);
    for (const [at, make] of steps) {
      const action = typeof make === "function" ? make(saved) : make;
      saved = applyRun(engine, saved, action, at).saved;
    }
    return saved;
  };
  const storeWith = (entries) => {
    const map = new Map(entries);
    return (key) => map.get(key) ?? null;
  };
  const prodSteps = (engine, startAt, { answer = true, ridge = true, draft = null } = {}) => {
    const steps = [
      [startAt, { type: "start", mode: "standard" }],
      [startAt, { type: "choose", challenge: "synth-base-a" }],
      [startAt + 3000, { type: "present" }],
    ];
    if (answer) {
      steps.push([startAt + 3000, { type: "answer", challenge: "synth-base-a", option: "a-correct" }]);
      steps.push([startAt + 3000, { type: "continue" }]);
      steps.push([startAt + 3000, (s) => ({ type: "visualDone", id: s.state.request.id })]);
    }
    if (ridge) {
      steps.push([startAt + 3000, { type: "choose", challenge: "synth-ridge-a" }]);
      steps.push([startAt + 6000, { type: "tick" }]);
      if (draft) steps.push([startAt + 6000, { type: "draft", challenge: "synth-ridge-a", submission: { kind: "recall", guesses: draft } }]);
    }
    void engine;
    return steps;
  };

  // No journals: fresh current today edition.
  let selection = selectOfficialEntry(
    payload([prodPayload(v2Mountain), prodPayload(v1Mountain, false)], [prodPayload(yesterdayMountain)]),
    storeWith([]), Date.parse("2026-12-20T08:00:00.000Z"));
  assert.deepEqual([selection.kind, selection.mountain.version, selection.resumed], ["production", "synthetic-v2", false]);

  // Still-valid previous run (Ridge resolved-failed presentation, overall
  // window still open) wins over today.
  const yEngine = productionEngine(yesterdayMountain);
  const yStart = Date.parse("2026-12-19T23:55:00.000Z");
  const ySaved = applySeq(yEngine, [...prodSteps(yEngine, yStart),
    [yStart + 66_000, { type: "tick" }]]);
  assert.equal(ySaved.state.phase, "resolved");
  selection = selectOfficialEntry(
    payload([prodPayload(todayMountain)], [prodPayload(yesterdayMountain)]),
    storeWith([[runKey(yEngine), JSON.stringify(ySaved.journal)]]),
    Date.parse("2026-12-20T00:05:00.000Z"));
  assert.deepEqual([selection.kind, selection.mountain.date, selection.resumed], ["production", "2026-12-19", true]);

  // Previous run whose preview tick expires the window (passing Ridge draft
  // would advance) is complete/abandoned, so today is selected.
  const ySavedPassing = applySeq(yEngine, prodSteps(yEngine, yStart,
    { draft: ["North1", "North2", "North3", "North4", "North5"] }));
  selection = selectOfficialEntry(
    payload([prodPayload(todayMountain)], [prodPayload(yesterdayMountain)]),
    storeWith([[runKey(yEngine), JSON.stringify(ySavedPassing.journal)]]),
    yStart + 903_000 + 3000);
  assert.deepEqual([selection.kind, selection.mountain.date], ["production", "2026-12-20"]);

  // Pinned older today version wins over the current payload version.
  const v1Engine = productionEngine(v1Mountain);
  const tStart = Date.parse("2026-12-20T07:00:00.000Z");
  const v1Saved = applySeq(v1Engine, prodSteps(v1Engine, tStart, { ridge: false }));
  selection = selectOfficialEntry(
    payload([prodPayload(v2Mountain), prodPayload(v1Mountain, false)], []),
    storeWith([[runKey(v1Engine), JSON.stringify(v1Saved.journal)]]),
    tStart + 60_000);
  assert.deepEqual([selection.kind, selection.mountain.version, selection.resumed], ["production", "synthetic-v1", true]);

  // Legacy Base today run is selected on the legacy branch.
  const legacyEngine = baseCampEngine(legacyToday);
  const legacyQuestion = legacyToday.stages.impossible[0];
  const legacyCorrect = legacyQuestion.options.find((o) => o.classification === "correct").id;
  const legacySaved = applySeq(legacyEngine, [
    [tStart, { type: "start", mode: "standard" }],
    [tStart, { type: "choose", challenge: legacyQuestion.id }],
    [tStart + 3000, { type: "present" }],
  ]);
  assert.equal(legacySaved.state.phase, "active");
  selection = selectOfficialEntry(
    payload([prodPayload(todayMountain)], []),
    storeWith([[runKey(legacyEngine), JSON.stringify(legacySaved.journal)]]),
    tStart + 5000);
  assert.deepEqual([selection.kind, selection.resumed], ["legacy", true]);
  assert.equal(selection.mountain.stages.impossible[0].options.find((o) => o.id === legacyCorrect).classification, "correct");

  // Legacy yesterday still in category phase (valid) beats a fresh today.
  const yLegacyEngine = baseCampEngine(legacyYesterday);
  const yLegacyQuestion = legacyYesterday.stages.impossible[0];
  const yLegacyCorrect = yLegacyQuestion.options.find((o) => o.classification === "correct").id;
  const yLegacySaved = applySeq(yLegacyEngine, [
    [yStart, { type: "start", mode: "standard" }],
    [yStart, { type: "choose", challenge: yLegacyQuestion.id }],
    [yStart + 3000, { type: "present" }],
    [yStart + 3000, { type: "answer", challenge: yLegacyQuestion.id, option: yLegacyCorrect }],
    [yStart + 3000, { type: "continue" }],
    [yStart + 3000, (s) => ({ type: "visualDone", id: s.state.request.id })],
  ]);
  assert.equal(yLegacySaved.state.phase, "category");
  selection = selectOfficialEntry(
    payload([prodPayload(todayMountain)], []),
    storeWith([[runKey(yLegacyEngine), JSON.stringify(yLegacySaved.journal)]]),
    Date.parse("2026-12-20T00:05:00.000Z"));
  assert.deepEqual([selection.kind, selection.mountain.date, selection.resumed], ["legacy", "2026-12-19", true]);

  // Incompatible today journal: selection stays on today's production
  // engine (its incompatible panel surfaces) instead of spawning fresh.
  const todayEngine = productionEngine(todayMountain);
  selection = selectOfficialEntry(
    payload([prodPayload(todayMountain)], []),
    storeWith([[runKey(todayEngine), "{broken"]]),
    tStart + 5000);
  assert.deepEqual([selection.kind, selection.mountain.version], ["production", todayMountain.version]);

  // No eligible edition and no run: explicit unavailable selection.
  selection = selectOfficialEntry(payload([], []), storeWith([]), tStart);
  assert.equal(selection.kind, "unavailable");
});

test("production engine plays all four Base/Ridge route combinations on a synthetic Mountain", () => {
  const mountain = syntheticMountain();
  for (const baseQuestion of mountain.stages.impossible) {
    for (const ridgeQuestion of mountain.stages.recall) {
      const attempt = prodAttempt(mountain);
      attempt.send({ type: "start", mode: "standard" });
      attempt.send({ type: "choose", challenge: baseQuestion.id });
      attempt.send({ type: "present" }, 3000);
      const correctOption = baseQuestion.options.find((o) => o.classification === "correct");
      assert.equal(attempt.state.phase, "active");
      attempt.send({ type: "answer", challenge: baseQuestion.id, option: correctOption.id });
      assert.equal(attempt.state.result.passed, true);
      attempt.send({ type: "continue" });
      finishVisual(attempt);
      attempt.send({ type: "choose", challenge: ridgeQuestion.id });
      attempt.send({ type: "tick" }, 3000);
      draft(attempt, { kind: "recall", guesses: ridgeQuestion.answers.slice(0, 5).map((a) => a.text) });
      lock(attempt);
      assert.equal(attempt.state.result.passed, true, `${baseQuestion.id}/${ridgeQuestion.id}`);
      assert.equal(attempt.state.altitude, 3800);
    }
  }
});

test("official entry never falls back to a historical version and switch eligibility tracks attempt state", () => {
  const { Module } = require("node:module");
  const { baseCampMountain } = require("../game/base-camp-content.ts");
  const file = require.resolve("../components/official-daily-entry.tsx");
  const panel = new Module(file, module);
  const load = Module.createRequire(file);
  panel.require = (name) =>
    ["./daily-game", "./base-camp-game", "./daily-shell", "./daily-mountain-scene"].includes(name) ? {} : load(name);
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, file);
  const { selectOfficialEntry, eligibleToSwitch } = panel.exports;
  assert.equal(typeof eligibleToSwitch, "function");

  const todayMountain = syntheticMountain();
  const yesterdayMountain = { ...syntheticMountain(), ...dailyIdentity(new Date("2026-12-19T00:00:00.000Z")) };
  const v1Mountain = { ...todayMountain, version: "synthetic-v1" };
  const v2Mountain = { ...todayMountain, version: "synthetic-v2" };
  const legacyToday = baseCampMountain(new Date("2026-12-20T00:00:00.000Z"));
  const legacyYesterday = baseCampMountain(new Date("2026-12-19T00:00:00.000Z"));
  const payload = (todayList, yesterdayList) => ({ today: todayList, yesterday: yesterdayList, legacyToday, legacyYesterday });
  const applySeq = (engine, steps) => {
    let saved = emptyRun(engine);
    for (const [at, make] of steps) saved = applyRun(engine, saved, typeof make === "function" ? make(saved) : make, at).saved;
    return saved;
  };
  const storeWith = (entries) => { const map = new Map(entries); return (key) => map.get(key) ?? null; };
  const baseSteps = (startAt) => [
    [startAt, { type: "start", mode: "standard" }],
    [startAt, { type: "choose", challenge: "synth-base-a" }],
    [startAt + 3000, { type: "present" }],
  ];

  // Historical versions present, none current, no saved attempt: unavailable
  // (the last historical version is never a fresh-attempt fallback).
  let selection = selectOfficialEntry(
    payload([{ mountain: v1Mountain, current: false }], []), storeWith([]),
    Date.parse("2026-12-20T08:00:00.000Z"));
  assert.equal(selection.kind, "unavailable");

  // Historical version with a compatible pinned attempt still resumes it.
  const v1Engine = productionEngine(v1Mountain);
  const tStart = Date.parse("2026-12-20T07:00:00.000Z");
  const v1Saved = applySeq(v1Engine, baseSteps(tStart));
  selection = selectOfficialEntry(
    payload([{ mountain: v1Mountain, current: false }], []),
    storeWith([[runKey(v1Engine), JSON.stringify(v1Saved.journal)]]), tStart + 5000);
  assert.deepEqual([selection.kind, selection.mountain.version, selection.resumed], ["production", "synthetic-v1", true]);

  // Missing pinned version (journal from a version absent from the payload):
  // selection stays on today's current production engine so the existing
  // incompatible-attempt panel surfaces on the original key.
  const v0Engine = productionEngine({ ...todayMountain, version: "synthetic-v0" });
  const v0Saved = applySeq(v0Engine, baseSteps(tStart));
  selection = selectOfficialEntry(
    payload([{ mountain: v2Mountain, current: true }], []),
    storeWith([[runKey(v0Engine), JSON.stringify(v0Saved.journal)]]), tStart + 5000);
  assert.deepEqual([selection.kind, selection.mountain.version], ["production", "synthetic-v2"]);

  // Previous-day recovery works even when today's edition is unavailable.
  const yEngine = productionEngine(yesterdayMountain);
  const yStart = Date.parse("2026-12-19T23:55:00.000Z");
  const ySaved = applySeq(yEngine, [
    ...baseSteps(yStart),
    [yStart + 3000, { type: "answer", challenge: "synth-base-a", option: "a-correct" }],
    [yStart + 3000, { type: "continue" }],
    [yStart + 3000, (s) => ({ type: "visualDone", id: s.state.request.id })],
    [yStart + 3000, { type: "choose", challenge: "synth-ridge-a" }],
    [yStart + 6000, { type: "tick" }],
  ]);
  selection = selectOfficialEntry(
    payload([], [{ mountain: yesterdayMountain, current: true }]),
    storeWith([[runKey(yEngine), JSON.stringify(ySaved.journal)]]),
    yStart + 60_000);
  assert.deepEqual([selection.kind, selection.mountain.date, selection.resumed], ["production", "2026-12-19", true]);

  // Switch eligibility follows the live journal preview, in both directions.
  const activeSelection = { kind: "production", mountain: yesterdayMountain, resumed: true };
  const activeRaw = storeWith([[runKey(yEngine), JSON.stringify(ySaved.journal)]]);
  const completedSaved = applySeq(yEngine, [
    ...baseSteps(yStart),
    [yStart + 3000, { type: "answer", challenge: "synth-base-a", option: "a-correct" }],
    [yStart + 3000, { type: "continue" }],
    [yStart + 3000, (s) => ({ type: "visualDone", id: s.state.request.id })],
    [yStart + 3000, { type: "choose", challenge: "synth-ridge-a" }],
    [yStart + 6000, { type: "tick" }],
    [yStart + 6000, { type: "lock", challenge: "synth-ridge-a" }],
    [yStart + 6000, { type: "continue" }],
  ]);
  assert.equal(completedSaved.state.phase, "complete");
  const completedRaw = storeWith([[runKey(yEngine), JSON.stringify(completedSaved.journal)]]);
  assert.equal(eligibleToSwitch(activeSelection, completedRaw, yStart + 900_000 + 60_000), true,
    "terminally complete preview becomes eligible after midnight");
  assert.equal(eligibleToSwitch(activeSelection, activeRaw, yStart + 900_000 + 60_000), false,
    "settled-but-unfinished presentation stays with its own edition");
  assert.equal(eligibleToSwitch(activeSelection, activeRaw, yStart + 30_000), false,
    "same-day active attempt is never eligible");
  assert.equal(eligibleToSwitch(activeSelection, storeWith([]), yStart + 900_000 + 60_000), true,
    "never-started attempt is idle-eligible");
  assert.equal(eligibleToSwitch(activeSelection, storeWith([[runKey(yEngine), "{broken"]]), yStart + 900_000 + 60_000), false,
    "incompatible attempt is never eligible");
  assert.equal(eligibleToSwitch({ kind: "unavailable" }, storeWith([]), yStart + 900_000), true);
});

test("official start guard blocks idle stale-day starts and fails closed on storage errors", () => {
  const { Module } = require("node:module");
  const { baseCampMountain } = require("../game/base-camp-content.ts");
  const file = require.resolve("../components/official-daily-entry.tsx");
  const panel = new Module(file, module);
  const load = Module.createRequire(file);
  panel.require = (name) =>
    ["./daily-game", "./base-camp-game", "./daily-shell", "./daily-mountain-scene"].includes(name) ? {} : load(name);
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, file);
  const { canStartAttempt, eligibleToSwitch } = panel.exports;
  assert.equal(typeof canStartAttempt, "function");

  const yesterdayMountain = { ...syntheticMountain(), ...dailyIdentity(new Date("2026-12-19T00:00:00.000Z")) };
  const selection = { kind: "production", mountain: yesterdayMountain, resumed: false };
  const yEngine = productionEngine(yesterdayMountain);
  const key = runKey(yEngine);
  const yStart = Date.parse("2026-12-19T23:55:00.000Z");
  const startedSaved = applyRun(yEngine, emptyRun(yEngine), { type: "start", mode: "standard" }, yStart).saved;
  const startedRaw = storeWithEntry(key, JSON.stringify(startedSaved.journal));
  function storeWithEntry(k, v) { return (lookup) => lookup === k ? v : null; }
  const noJournal = () => null;
  const throwing = () => { throw new Error("storage unavailable"); };

  // Idle previous-day edition, estimated date moved forward: blocked.
  assert.equal(canStartAttempt(selection, noJournal, yStart + 400_000), false);
  // Already-started previous-day attempt keeps its original edition.
  assert.equal(canStartAttempt(selection, startedRaw, yStart + 400_000), true);
  // Same-day and backward-clock cases are never treated as a new day.
  assert.equal(canStartAttempt(selection, noJournal, yStart + 60_000), true);
  assert.equal(canStartAttempt(selection, noJournal, yStart - 86_400_000), true);
  // Incompatible and throwing storage fail closed in the forward direction.
  assert.equal(canStartAttempt(selection, () => "{broken", yStart + 400_000), false);
  assert.equal(canStartAttempt(selection, throwing, yStart + 400_000), false);
  assert.equal(canStartAttempt({ kind: "unavailable" }, noJournal, yStart + 400_000), false);
  assert.equal(canStartAttempt(null, noJournal, yStart + 400_000), false);
  // Switch eligibility is forward-only in both directions.
  assert.equal(eligibleToSwitch(selection, noJournal, yStart - 86_400_000), false);
  assert.equal(eligibleToSwitch(selection, noJournal, yStart + 400_000), true);
});

test("stale queued load and tick callbacks do not write after cleanup, submitted edits still complete", () => {
  const { Module } = require("node:module");
  const attempt = run(); openRecall(attempt);
  draft(attempt, { kind: "recall", guesses: ["Pine"] });
  const key = runKey(attempt.engine);
  const asSchema2 = (journal) => {
    const copy = structuredClone(journal);
    copy.schema = 2;
    delete copy.draftRev;
    copy.ridge.rows = copy.ridge.rows.map(({ id, value }) => ({ id, value }));
    return JSON.stringify(copy);
  };
  const store = new Map([[key, asSchema2(attempt.saved.journal)]]);
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const file = require.resolve("../components/use-daily-run.ts");
  const panel = new Module(file, module);
  const load = Module.createRequire(file);
  const states = [], refs = [], effects = [];
  let cursor = 0, ref = 0;
  const fakeReact = {
    useState(initial) {
      const i = cursor++;
      if (!(i in states)) states[i] = typeof initial === "function" ? initial() : initial;
      return [states[i], (next) => { states[i] = typeof next === "function" ? next(states[i]) : next; }];
    },
    useRef(initial) { const i = ref++; return refs[i] ??= { current: initial }; },
    useCallback(fn) { return fn; },
    useEffect(fn) { effects.push(fn); },
  };
  panel.require = (name) => name === "react" ? fakeReact : load(name);
  panel._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  const queue = [];
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
    locks: { request: (k, commit) => { queue.push(commit); return Promise.resolve(); } },
  } });
  globalThis.localStorage = storage;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const realDateNow = Date.now;
  Date.now = () => attempt.time;
  const schemaOf = () => JSON.parse(store.get(key)).schema;
  try {
    const { useDailyRun } = panel.exports;
    const api = useDailyRun(attempt.engine);
    const mount = effects[0];
    assert.equal(typeof mount, "function");
    const cleanup1 = mount();
    assert.equal(queue.length, 1, "first mount queues its load");
    cleanup1();
    const cleanup2 = mount();
    assert.equal(queue.length, 2, "remount queues a fresh load");
    queue.shift()();
    assert.equal(schemaOf(), 2, "obsolete load callback must not migrate/write after cleanup");
    queue.shift()();
    assert.equal(schemaOf(), 3, "current load migrates exactly once");
    // A draft operation submitted before cleanup is legitimate intent: it
    // still completes durably even though its adoption is discarded.
    const rev = readRun(storage, attempt.engine).journal.ridge.rows[0].rev;
    api.send({ type: "draftOp", challenge: "permits",
      operation: { kind: "editGuess", id: readRun(storage, attempt.engine).journal.ridge.rows[0].id, from: "Pine", to: "Oak", rev } });
    cleanup2();
    const cleanup3 = mount();
    assert.equal(queue.length, 2);
    queue.shift()();
    assert.deepEqual(readRun(storage, attempt.engine).state.draft.guesses, ["Oak"]);
    queue.shift()();
    // An obsolete tick queued before cleanup likewise must not write.
    store.set(key, asSchema2(readRun(storage, attempt.engine).journal));
    api.send({ type: "tick" });
    cleanup3();
    const cleanup4 = mount();
    queue.shift()();
    assert.equal(schemaOf(), 2, "obsolete tick callback must not migrate/write after cleanup");
    queue.shift()();
    assert.equal(schemaOf(), 3);
    cleanup4();
  } finally {
    Date.now = realDateNow;
    delete globalThis.localStorage;
    delete globalThis.window;
    delete globalThis.document;
    if (navigatorDescriptor) Object.defineProperty(globalThis, "navigator", navigatorDescriptor);
  }
});
