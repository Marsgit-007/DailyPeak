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
        prompt: "Summit register excerpt, recorded in visit order: Camp H was chained shut and logged no guests; Camp C had its gate open and guests logged; Camp J was chained shut and logged no guests; Camp A had its gate open and guests logged; Camp F was chained shut and logged no guests; Camp E had its gate open and guests logged; Camp B had its gate open and guests logged; Camp G was chained shut and logged no guests; Camp D had its gate open and guests logged; Camp I was chained shut and logged no guests. Select the statements that match the register.",
        statements: [..."ABCDEFGHIJ"].map((letter, index) => ({ id: letter, text: `Camp ${letter} is open.`,
          true: index < 5, explanation: `Camp ${letter} is logged as ${index < 5 ? "open" : "closed"}.` })) },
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
