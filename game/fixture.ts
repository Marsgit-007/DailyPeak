import { dailyIdentity, type DailyMountain } from "./daily";
import { matchRecallAnswers } from "./recall-matching";
import type { Resolution, Rules, Validator } from "./run";
import { traversalWorld } from "../environment/vertical-traversal";

const sources = [{ label: "DailyPeak fictional development fixture" }];
const permits = ["Pine", "Alder", "Willow", "Rowan", "Birch", "Juniper", "Yew", "Ash", "Oak", "Hazel"];
const waypoints = ["Tarn", "Saddle", "Cirque", "Moraine", "Ridge", "Spur", "Cairn", "Col", "Basin", "Pass"];
const recall = (id: string, category: string, words: string[]) => ({
  kind: "recall" as const, id, category, sources, format: "bounded" as const,
  prompt: `Name entries on the fictional ${category.toLowerCase()} register.`,
  answers: words.map((text, index) => ({ id: String(index), text, aliases: index === 0 ? [`Mount ${text}`] : [] })),
});

export function fixtureMountain(day: Date): DailyMountain {
  return {
    ...dailyIdentity(day), schema: 1, version: "fixture-1", publication: "fixture",
    stages: {
      impossible: [
        { kind: "impossible", id: "trail", category: "Trail signs", sources,
          prompt: "The hut log records an eastbound route. Which mark matches the log?",
          options: [
            { id: "east", text: "Eastbound", classification: "correct", explanation: "The route in the log runs east." },
            { id: "west", text: "Westbound", classification: "plausibleWrong", explanation: "It is a valid route in the fixture, but the log records east." },
            { id: "up", text: "Straight up the compass", classification: "impossible", explanation: "A compass direction lies in the horizontal plane." },
          ] },
        { kind: "impossible", id: "weather", category: "Weather notes", sources,
          prompt: "The fictional station reports 2 cm of precipitation as snow. What fell?",
          options: [
            { id: "rain", text: "2 cm of rain", classification: "plausibleWrong", explanation: "Rain is possible, but snow was recorded." },
            { id: "negative", text: "−2 cm of snow", classification: "impossible", explanation: "An amount fallen cannot be negative." },
            { id: "snow", text: "2 cm of snow", classification: "correct", explanation: "This matches the station report." },
          ] },
      ],
      recall: [recall("permits", "Tree permits", permits), recall("waypoints", "Trail markers", waypoints)],
      finalFive: { kind: "finalFive", id: "summit", category: "Summit register", sources,
        prompt: "Summit register excerpt: Camp H was padlocked shut and the guest book had no entries that night; Camp C had its gate open, the guest book was signed by two climbers, and the water barrel had been refilled; Camp J was chained shut with no overnight guests logged; Camp A had its gate open and the guest book recorded visitors who reported a clear path to the col; Camp F was chained shut and logged no guests; Camp E had its gate open, with climbers signed in and the stove cache stocked for the following day; Camp B had its gate open and its guest book recorded a party that left before dawn; Camp G was padlocked shut and no guests were logged; Camp D had its gate open, the guest book was signed, and the log noted firewood stacked by the door; Camp I was chained shut and recorded no guests. Select the statements that match the register.",
        statements: [
          { id: "A", text: "Camp A had its gate open, and visitors there reported that the path to the col was clear.",
            true: true, explanation: "Camp A had its gate open and visitors reported a clear path to the col." },
          { id: "B", text: "Camp B had its gate open, and its guest book recorded a party that left before dawn.",
            true: true, explanation: "Camp B had its gate open and a party in its guest book left before dawn." },
          { id: "C", text: "Camp C was open to guests, its guest book was signed by two climbers, and its water barrel had been refilled.",
            true: true, explanation: "Camp C had its gate open, two climbers signed the guest book, and the water barrel was refilled." },
          { id: "D", text: "Camp D had its gate open with signed guest-book entries, and firewood was stacked by the door.",
            true: true, explanation: "Camp D had its gate open, the guest book was signed, and firewood was stacked by the door." },
          { id: "E", text: "Camp E was open to climbers, with guests signed in and the stove cache stocked for the following day.",
            true: true, explanation: "Camp E had its gate open, guests were signed in, and the stove cache was stocked." },
          { id: "F", text: "Camp F was open to guests, and climbers rested there overnight before continuing toward the summit.",
            true: false, explanation: "Camp F was chained shut and logged no guests, so it was not open to overnight visitors." },
          { id: "G", text: "Camp G had its gate open, and a party signed the guest book during the night described in the register.",
            true: false, explanation: "Camp G was padlocked shut and no guests were logged that night." },
          { id: "H", text: "Camp H welcomed overnight guests through an open gate, and its guest book recorded their stay.",
            true: false, explanation: "Camp H was padlocked shut and the guest book had no entries that night." },
          { id: "I", text: "Camp I was open to visiting climbers, and its guest book recorded people who stayed overnight.",
            true: false, explanation: "Camp I was chained shut and recorded no guests that night." },
          { id: "J", text: "Camp J had an open gate, with guests logged and supplies available for visiting climbers.",
            true: false, explanation: "Camp J was chained shut with no overnight guests logged." },
        ] },
    },
  };
}

// Review values only. No altitude reward or altitude-based qualification is defined for Final Five.
export const fixtureRules: Rules = {
  version: "fixture-rules-2",
  countdownMs: 3000,
  attempt: { starts: "run", durationMs: { standard: 30 * 60_000, extended: 30 * 60_000, untimed: 30 * 60_000 } },
  timeMs: {
    standard: { impossible: 15_000, recall: 60_000, finalFive: 45_000 },
    extended: { impossible: 120_000, recall: 120_000, finalFive: 120_000 },
    untimed: { impossible: null, recall: null, finalFive: null },
  },
  base: { plausiblePass: true, correctScore: 1, plausibleScore: 0, correctAltitude: 800, plausibleAltitude: 100 },
  altitude: { start: 0, minimum: 0, maximum: traversalWorld.maximum, ridge: { gain: 600, loss: 300, floor: "stageStart" }, summit: null },
  ridge: { cap: 10, passNet: 5, penalty: 1, ropeSeconds: { standard: 10, extended: 10, untimed: 0 } },
  summit: { cap: 5, passNet: 3, penalty: 1 },
};

export const fixtureValidator: Validator = (challenge, values): Resolution[] => {
  if (challenge.kind === "impossible") {
    const option = challenge.options.find(({ id }) => id === values[0]);
    return option ? [{ value: option.text, id: option.id, classification: option.classification, explanation: option.explanation }] : [];
  }
  if (challenge.kind === "finalFive") return values.flatMap((value) => {
    const statement = challenge.statements.find(({ id }) => id === value);
    return statement ? [{ value: statement.text, id: statement.id, classification: statement.true ? "correct" : "incorrect",
      explanation: statement.explanation }] : [];
  });
  return matchRecallAnswers(challenge.answers, values);
};
