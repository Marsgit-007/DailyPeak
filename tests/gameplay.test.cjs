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
  for (const statement of summit.statements) assert.ok(statement.text.trim() && statement.explanation.trim());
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
    if (["./stage-timer", "./daily-mountain-scene", "./use-daily-run", "./daily-shell"].includes(name)) return {};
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
  assert.ok(!singleSession.frames[0].text.includes("Camp E is open."));
  assert.ok(singleSession.frames[1].text.includes("1 of 1 revealed"));
  assert.ok(singleSession.frames[1].text.includes("Camp E is open."));
  assert.ok(singleSession.frames[1].text.includes("Correct"));
  assert.ok(singleSession.frames[1].text.includes("Camp E is logged as open."));
  // One live region only: progress, then the newly revealed correct entry,
  // then the failed qualification and net at the summary.
  singleSession.frames.forEach((frame) => assert.equal(frame.live.length, 1));
  assert.deepEqual(singleSession.frames.map((frame) => frame.live[0]), [
    "0 of 1 revealed",
    "1 of 1 revealed: Camp E is open. Correct",
    "This stage ended the climb. Net score 1.",
  ]);
  singleSession.frames.slice(0, 2).forEach(assertNoSummary);
  const singleSummary = singleSession.frames[2].text;
  assert.ok(singleSummary.includes("ended the climb"));
  assert.ok(singleSummary.includes("Earned altitude"));
  assert.ok(singleSummary.includes("Net score 1"));
  assert.ok(singleSummary.includes("Truth key"));
  assert.ok(singleSummary.includes("Camp F is open.") && singleSummary.includes("False"));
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
  assert.ok(multipleSession.frames[1].text.includes("Camp E is open."));
  assert.ok(!multipleSession.frames[1].text.includes("Camp B is open."));
  assert.ok(multipleSession.frames[2].text.includes("Camp B is open."));
  assert.ok(!multipleSession.frames[2].text.includes("Camp F is open."));
  assert.ok(multipleSession.frames[3].text.includes("3 of 3 revealed"));
  assert.ok(multipleSession.frames[3].text.includes("Camp F is open."));
  assert.ok(multipleSession.frames[3].text.includes("Incorrect"));
  assert.ok(multipleSession.frames[3].text.includes("Camp F is logged as closed."));
  // Each live announcement names only the newest entry (correct, correct,
  // then the separate last incorrect reveal); qualification and net are
  // announced only in the summary frame, never as a repeated list.
  multipleSession.frames.forEach((frame) => assert.equal(frame.live.length, 1));
  assert.deepEqual(multipleSession.frames.map((frame) => frame.live[0]), [
    "0 of 3 revealed",
    "1 of 3 revealed: Camp E is open. Correct",
    "2 of 3 revealed: Camp B is open. Correct",
    "3 of 3 revealed: Camp F is open. Incorrect",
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
    "1 of 5 revealed: Camp A is open. Correct",
    "2 of 5 revealed: Camp B is open. Correct",
    "3 of 5 revealed: Camp C is open. Correct",
    "4 of 5 revealed: Camp D is open. Correct",
    "5 of 5 revealed: Camp E is open. Correct",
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
  assert.ok(!restarted.frames[0].text.includes("Camp E is open."));
  assert.ok(restarted.frames[3].text.includes("Camp F is logged as closed."));
  assertNoSummary(restarted.frames[3]);
  restarted.frames.forEach((frame) => assert.equal(frame.live.length, 1));
  assert.deepEqual(restarted.frames.map((frame) => frame.live[0]),
    multipleSession.frames.map((frame) => frame.live[0]));
  assert.equal(restarted.frames[0].live[0], "0 of 3 revealed");
  assert.equal(restarted.frames[3].live[0], "3 of 3 revealed: Camp F is open. Incorrect");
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
    ["./stage-timer", "./daily-mountain-scene", "./use-daily-run", "./daily-shell"].includes(name)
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
