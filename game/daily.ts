export type Source = { label: string; url?: string; snapshot?: string };
type Question = { id: string; category: string; prompt: string; sources: readonly Source[]; notes?: string };
export type ImpossibleClass = "correct" | "plausibleWrong" | "impossible";
export type Impossible = Question & {
  kind: "impossible";
  options: readonly { id: string; text: string; classification: ImpossibleClass; explanation: string }[];
};
export type Recall = Question & {
  kind: "recall"; format: "bounded" | "ranked";
  answers: readonly { id: string; text: string; aliases: readonly string[] }[];
};
export type FinalFive = Question & {
  kind: "finalFive";
  statements: readonly { id: string; text: string; true: boolean; explanation: string }[];
};
export type Challenge = Impossible | Recall | FinalFive;
export type Stage = Challenge["kind"];
export type DailyIdentity = { id: string; date: string; seed: string; scenario: "lastLight"; visualVersion: 1 };
export type DailyMountain = DailyIdentity & {
  schema: 1; version: string; publication: "fixture" | "published";
  stages: { impossible: readonly [Impossible, Impossible]; recall: readonly [Recall, Recall]; finalFive: FinalFive };
};
export type BaseCampMountain = Omit<DailyMountain, "stages"> & {
  stages: Pick<DailyMountain["stages"], "impossible">;
};
export type PlayableMountain = DailyMountain | BaseCampMountain;

export function dailyIdentity(now: Date): DailyIdentity {
  const date = now.toISOString().slice(0, 10);
  return { date, id: `mountain-${date}`, seed: `dailypeak-v1/${date}`, scenario: "lastLight", visualVersion: 1 };
}

export function puzzleDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && dailyIdentity(date).date === value ? date : undefined;
}

// Neutral draft duplicate checks only: NFC plus ordinary/ASCII-whitespace
// handling, preserving invisible characters, punctuation, accents and distinct
// spellings so draft editing never strips a guess into a different one.
export const normaliseAnswer = (value: string) =>
  value.normalize("NFC").toLowerCase().replace(/[ \t\n\v\f\r]+/g, " ").replace(/^ | $/g, "");

// Recall keys only: NFC, case-insensitive, ordinary space and standard ASCII
// whitespace collapsed. Accents, punctuation, word boundaries and exact digit
// sequences are preserved. Invisible, default-ignorable, joiner, format,
// non-ordinary-space and control characters reject the whole key rather than
// being stripped into an acceptable match.
const recallOrdinaryWhitespace = new Set([" ", "\t", "\n", "\v", "\f", "\r"]);
const unsafeRecallCharacter = new RegExp("[\\p{C}\\p{Z}\\p{Default_Ignorable_Code_Point}\\u2800]", "u");
function hasRejectedRecallCharacter(value: string): boolean {
  for (const char of value) {
    if (!recallOrdinaryWhitespace.has(char) && unsafeRecallCharacter.test(char)) return true;
  }
  return false;
}
export function normalizeRecallKey(value: string): string {
  if (typeof value !== "string" || hasRejectedRecallCharacter(value)) return "";
  return value.normalize("NFC").toLowerCase().replace(/ς/g, "σ").normalize("NFC")
    .replace(/[ \t\n\v\f\r]+/g, " ").replace(/^ | $/g, "");
}
export function challenges(mountain: PlayableMountain, stage: Stage): readonly Challenge[] {
  const { stages } = mountain;
  if (stage === "impossible") return stages.impossible;
  if (!("recall" in stages)) return [];
  return stage === "recall" ? stages.recall : [stages.finalFive];
}

/** Editorial invariants for typed content. A future ingestion layer still needs to parse untrusted input. */
export function validateMountain(mountain: PlayableMountain): string[] {
  const errors: string[] = [];
  const date = puzzleDate(mountain.date);
  if (!date || dailyIdentity(date).id !== mountain.id || dailyIdentity(date).seed !== mountain.seed ||
    mountain.schema !== 1 || !mountain.version.trim()) errors.push("Invalid daily identity or version");
  const { stages } = mountain;
  const { impossible } = stages;
  if (impossible.length !== 2 || impossible.some((q) => q.kind !== "impossible") ||
    new Set(impossible.map((q) => q.category)).size !== 2)
    errors.push("Expected two distinct category choices per selectable stage");
  if ("recall" in stages && (stages.recall.length !== 2 || stages.recall.some((q) => q.kind !== "recall") ||
    stages.finalFive.kind !== "finalFive" || new Set(stages.recall.map((q) => q.category)).size !== 2))
    errors.push("Expected two Recall choices and one shared Final Five");
  const all = [...impossible, ...challenges(mountain, "recall"), ...challenges(mountain, "finalFive")];
  const unique = (values: readonly string[]) => values.every((value) => value.trim()) && new Set(values).size === values.length;
  if (!unique(all.map((q) => q.id))) errors.push("Challenge IDs must be unique");
  for (const q of all) {
    if (!q.prompt.trim() || !q.category.trim() || !q.sources.length || q.sources.some((source) => !source.label.trim()))
      errors.push(`${q.id}: missing prompt, category or source`);
    if (q.kind === "impossible" && (q.options.length !== 3 ||
      !["correct", "plausibleWrong", "impossible"].every((classification) => q.options.some((o) => o.classification === classification)) ||
      !unique(q.options.map((o) => o.id)) ||
      q.options.some((o) => !o.text.trim() || !o.explanation.trim()))) errors.push(`${q.id}: invalid options`);
    if (q.kind === "recall") {
      const keys = new Set<string>();
      let invalidKeys = !q.answers.length || !unique(q.answers.map((a) => a.id));
      for (const answer of q.answers) {
        for (const form of [answer.text, ...answer.aliases]) {
          const key = normalizeRecallKey(form);
          if (key === "" || keys.has(key)) invalidKeys = true;
          keys.add(key);
        }
      }
      if (invalidKeys) errors.push(`${q.id}: invalid answer keys`);
    }
    if (q.kind === "finalFive" && (q.statements.length !== 10 || q.statements.filter((s) => s.true).length !== 5 ||
      !unique(q.statements.map((s) => s.id)) || q.statements.some((s) => !s.text.trim() || !s.explanation.trim())))
      errors.push(`${q.id}: expected ten explained statements with five true`);
  }
  return errors;
}
