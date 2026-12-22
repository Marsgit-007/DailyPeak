import { normalizeRecallKey, puzzleDate, type FinalFive, type Impossible, type Recall } from "./daily";
import { productionRulesVersion } from "./production-rules";

// Offline editorial validation for publication editions (D05/D06). Decoding
// unknown input into typed editions is deliberately separate from editorial
// invariant validation: decode reports shape/type/bounds problems, validate
// reports content rules, and validateManifest adds cross-edition lifecycle
// rules. Nothing here fetches URLs or verifies facts; human approval remains
// a manual editorial record, never inferred from structural validity.

export type EditionStatus = "draft" | "approved" | "withdrawn";
export type DifficultyBand = "general" | "moderate" | "specialist";
export type EditorialSource = {
  label: string; url?: string; snapshot?: string; accessedAt?: string; publishedAt?: string;
};
export type ImpossibleEdition = Omit<Impossible, "sources"> & { sources: EditorialSource[] };
export type RecallEdition = Omit<Recall, "sources"> & {
  sources: EditorialSource[];
  scope?: string; ties?: string; methodology?: string; referenceDate?: string;
};
export type FinalFiveEdition = Omit<FinalFive, "sources"> & { sources: EditorialSource[] };
export type Edition = {
  // Null only for genuinely unscheduled approved reserves (Finding C):
  // a reserve has no assigned publication date until manual assignment
  // creates a dated, non-reserve version.
  date: string | null; version: string; rulesVersion: string; status: EditionStatus;
  approvedAt?: string | null; approvedBy?: string | null;
  current?: boolean; reserve?: boolean; difficultyBand?: DifficultyBand;
  stages: { impossible: ImpossibleEdition[]; recall: RecallEdition[]; finalFive: FinalFiveEdition };
};
export type DiagnosticSeverity = "error" | "review";
export type EditorialDiagnostic = {
  edition?: string; version?: string; challengeId?: string; field: string;
  severity: DiagnosticSeverity; code: string; message: string;
};

// Scoped technical limits (not gameplay rules): bounded input sizes so the
// offline CLI and tests stay deterministic on malformed/hostile files.
export const EDITORIAL_LIMITS = {
  maxEditions: 400,
  maxString: 2_000,
  maxId: 80,
  maxPrompt: 500,
  maxCategory: 120,
  maxOptionText: 300,
  maxExplanation: 1_000,
  maxAnswers: 500,
  maxAliasesPerAnswer: 20,
  maxStatements: 50,
  maxOptions: 10,
  maxSources: 20,
  maxSourceLabel: 200,
  maxUrl: 2_048,
} as const;

const STATUSES: readonly EditionStatus[] = ["draft", "approved", "withdrawn"];
const BANDS: readonly DifficultyBand[] = ["general", "moderate", "specialist"];
const PLACEHOLDER_MARKERS = /\b(fixture|synthetic|placeholder|lorem ipsum|todo|tbd)\b/i;

type Collector = EditorialDiagnostic[];
const diag = (into: Collector, severity: DiagnosticSeverity, code: string, field: string, message: string, edition?: string, challengeId?: string) => {
  into.push({ ...(edition ? { edition } : {}), ...(challengeId ? { challengeId } : {}), field, severity, code, message });
};
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const validCalendarDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}/.test(value) && puzzleDate(value.slice(0, 10)) !== null &&
  (value.length === 10 || !Number.isNaN(Date.parse(value)));

function decString(into: Collector, record: Record<string, unknown>, key: string, field: string, max: number, edition?: string, challengeId?: string): string {
  const value = record[key];
  if (typeof value !== "string") {
    diag(into, "error", "invalid-type", field, `Expected a string at ${field}.`, edition, challengeId);
    return "";
  }
  if (value.length > max) diag(into, "error", "field-too-long", field, `Value at ${field} exceeds ${max} characters.`, edition, challengeId);
  return value;
}
function optString(into: Collector, record: Record<string, unknown>, key: string, field: string, max: number, edition?: string, challengeId?: string): string | undefined {
  const value = record[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    diag(into, "error", "invalid-type", field, `Expected a string at ${field}.`, edition, challengeId);
    return undefined;
  }
  if (value.length > max) diag(into, "error", "field-too-long", field, `Value at ${field} exceeds ${max} characters.`, edition, challengeId);
  return value;
}
function decArray(into: Collector, record: Record<string, unknown>, key: string, field: string, max: number, edition?: string, challengeId?: string): unknown[] {
  const value = record[key];
  if (!Array.isArray(value)) {
    diag(into, "error", "invalid-type", field, `Expected an array at ${field}.`, edition, challengeId);
    return [];
  }
  if (value.length > max) diag(into, "error", "collection-too-large", field, `Collection at ${field} exceeds ${max} entries.`, edition, challengeId);
  return value;
}
function decSources(into: Collector, record: Record<string, unknown>, field: string, edition?: string, challengeId?: string): EditorialSource[] {
  return decArray(into, record, "sources", field, EDITORIAL_LIMITS.maxSources, edition, challengeId).map((raw, i) => {
    const at = `${field}[${i}]`;
    if (!isRecord(raw)) { diag(into, "error", "invalid-type", at, `Expected an object at ${at}.`, edition, challengeId); return { label: "" }; }
    const url = optString(into, raw, "url", `${at}.url`, EDITORIAL_LIMITS.maxUrl, edition, challengeId);
    const snapshot = optString(into, raw, "snapshot", `${at}.snapshot`, EDITORIAL_LIMITS.maxString, edition, challengeId);
    const accessedAt = optString(into, raw, "accessedAt", `${at}.accessedAt`, EDITORIAL_LIMITS.maxString, edition, challengeId);
    const publishedAt = optString(into, raw, "publishedAt", `${at}.publishedAt`, EDITORIAL_LIMITS.maxString, edition, challengeId);
    return {
      label: decString(into, raw, "label", `${at}.label`, EDITORIAL_LIMITS.maxSourceLabel, edition, challengeId),
      ...(url !== undefined ? { url } : {}),
      ...(snapshot !== undefined ? { snapshot } : {}),
      ...(accessedAt !== undefined ? { accessedAt } : {}),
      ...(publishedAt !== undefined ? { publishedAt } : {}),
    };
  });
}
function decChallengeBase(into: Collector, raw: unknown, field: string, edition?: string): { id: string; category: string; prompt: string; sources: EditorialSource[] } {
  if (!isRecord(raw)) {
    diag(into, "error", "invalid-type", field, `Expected an object at ${field}.`, edition);
    return { id: "", category: "", prompt: "", sources: [] };
  }
  const id = decString(into, raw, "id", `${field}.id`, EDITORIAL_LIMITS.maxId, edition);
  return {
    id,
    category: decString(into, raw, "category", `${field}.category`, EDITORIAL_LIMITS.maxCategory, edition, id || undefined),
    prompt: decString(into, raw, "prompt", `${field}.prompt`, EDITORIAL_LIMITS.maxPrompt, edition, id || undefined),
    sources: decSources(into, raw, `${field}.sources`, edition, id || undefined),
  };
}

export function decodeEdition(input: unknown): { edition?: Edition; diagnostics: EditorialDiagnostic[] } {
  const diagnostics: Collector = [];
  if (!isRecord(input)) {
    diag(diagnostics, "error", "invalid-type", "edition", "An edition must be a JSON object, not an array or scalar.");
    return { diagnostics };
  }
  const versionTag = typeof input.version === "string" && input.version ? input.version : undefined;
  const withVersion = (list: EditorialDiagnostic[]) =>
    versionTag ? list.map((d) => (d.version ? d : { ...d, version: versionTag })) : list;
  // Unscheduled reserves (reserve: true) carry date null; every other
  // record requires a date string at decode time.
  const date: string | null = input.reserve === true && (input.date === null || input.date === undefined)
    ? null : decString(diagnostics, input, "date", "date", 40);
  const editionTag = date || undefined;
  const version = decString(diagnostics, input, "version", "version", 40, editionTag);
  const rulesVersion = decString(diagnostics, input, "rulesVersion", "rulesVersion", 40, editionTag);
  const statusRaw = decString(diagnostics, input, "status", "status", 20, editionTag);
  const status = STATUSES.find((s) => s === statusRaw) ?? "draft";
  if (!STATUSES.includes(statusRaw as EditionStatus))
    diag(diagnostics, "error", "invalid-status", "status", `Status must be one of ${STATUSES.join(", ")}.`, editionTag);
  const approvedAtRaw = input.approvedAt;
  if (approvedAtRaw !== undefined && approvedAtRaw !== null && typeof approvedAtRaw !== "string")
    diag(diagnostics, "error", "invalid-type", "approvedAt", "approvedAt must be a string or null.", editionTag);
  const approvedByRaw = input.approvedBy;
  if (approvedByRaw !== undefined && approvedByRaw !== null && typeof approvedByRaw !== "string")
    diag(diagnostics, "error", "invalid-type", "approvedBy", "approvedBy must be a string or null.", editionTag);
  for (const flag of ["current", "reserve"] as const) {
    const value = input[flag];
    if (value !== undefined && typeof value !== "boolean")
      diag(diagnostics, "error", "invalid-type", flag, `${flag} must be a boolean when present.`, editionTag);
  }
  const bandRaw = input.difficultyBand;
  if (bandRaw !== undefined && !BANDS.includes(bandRaw as DifficultyBand))
    diag(diagnostics, "error", "invalid-difficulty-band", "difficultyBand", `difficultyBand must be one of ${BANDS.join(", ")}.`, editionTag);

  const stagesRaw = input.stages;
  if (!isRecord(stagesRaw)) {
    diag(diagnostics, "error", "invalid-type", "stages", "stages must be an object with impossible, recall and finalFive.", editionTag);
    return { diagnostics: withVersion(diagnostics) };
  }
  const impossible: ImpossibleEdition[] = decArray(diagnostics, stagesRaw, "impossible", "stages.impossible", 10, editionTag).map((raw, i) => {
    const field = `stages.impossible[${i}]`;
    const base = decChallengeBase(diagnostics, raw, field, editionTag);
    const record = isRecord(raw) ? raw : {};
    const options = decArray(diagnostics, record, "options", `${field}.options`, EDITORIAL_LIMITS.maxOptions, editionTag, base.id || undefined).map((opt, j) => {
      const at = `${field}.options[${j}]`;
      if (!isRecord(opt)) { diag(diagnostics, "error", "invalid-type", at, `Expected an object at ${at}.`, editionTag, base.id || undefined); return { id: "", text: "", classification: "correct" as const, explanation: "" }; }
      const classification = decString(diagnostics, opt, "classification", `${at}.classification`, 20, editionTag, base.id || undefined);
      if (classification !== "correct" && classification !== "plausibleWrong" && classification !== "impossible")
        diag(diagnostics, "error", "invalid-classification", `${at}.classification`, "Classification must be correct, plausibleWrong or impossible.", editionTag, base.id || undefined);
      return {
        id: decString(diagnostics, opt, "id", `${at}.id`, EDITORIAL_LIMITS.maxId, editionTag, base.id || undefined),
        text: decString(diagnostics, opt, "text", `${at}.text`, EDITORIAL_LIMITS.maxOptionText, editionTag, base.id || undefined),
        classification: (["correct", "plausibleWrong", "impossible"].includes(classification) ? classification : "correct") as Impossible["options"][number]["classification"],
        explanation: decString(diagnostics, opt, "explanation", `${at}.explanation`, EDITORIAL_LIMITS.maxExplanation, editionTag, base.id || undefined),
      };
    });
    return { ...base, kind: "impossible" as const, options };
  });
  const recall: RecallEdition[] = decArray(diagnostics, stagesRaw, "recall", "stages.recall", 10, editionTag).map((raw, i) => {
    const field = `stages.recall[${i}]`;
    const base = decChallengeBase(diagnostics, raw, field, editionTag);
    const record = isRecord(raw) ? raw : {};
    const formatRaw = decString(diagnostics, record, "format", `${field}.format`, 20, editionTag, base.id || undefined);
    if (formatRaw !== "bounded" && formatRaw !== "ranked")
      diag(diagnostics, "error", "invalid-format", `${field}.format`, "Recall format must be bounded or ranked.", editionTag, base.id || undefined);
    const answers = decArray(diagnostics, record, "answers", `${field}.answers`, EDITORIAL_LIMITS.maxAnswers, editionTag, base.id || undefined).map((ans, j) => {
      const at = `${field}.answers[${j}]`;
      if (!isRecord(ans)) { diag(diagnostics, "error", "invalid-type", at, `Expected an object at ${at}.`, editionTag, base.id || undefined); return { id: "", text: "", aliases: [] as string[] }; }
      const aliases = decArray(diagnostics, ans, "aliases", `${at}.aliases`, EDITORIAL_LIMITS.maxAliasesPerAnswer, editionTag, base.id || undefined)
        .map((alias, k) => {
          if (typeof alias !== "string") { diag(diagnostics, "error", "invalid-type", `${at}.aliases[${k}]`, `Expected a string at ${at}.aliases[${k}].`, editionTag, base.id || undefined); return ""; }
          if (alias.length > 150) diag(diagnostics, "error", "field-too-long", `${at}.aliases[${k}]`, "Alias exceeds 150 characters.", editionTag, base.id || undefined);
          return alias;
        });
      return {
        id: decString(diagnostics, ans, "id", `${at}.id`, EDITORIAL_LIMITS.maxId, editionTag, base.id || undefined),
        text: decString(diagnostics, ans, "text", `${at}.text`, 150, editionTag, base.id || undefined),
        aliases,
      };
    });
    const scope = optString(diagnostics, record, "scope", `${field}.scope`, EDITORIAL_LIMITS.maxString, editionTag, base.id || undefined);
    const ties = optString(diagnostics, record, "ties", `${field}.ties`, EDITORIAL_LIMITS.maxString, editionTag, base.id || undefined);
    const methodology = optString(diagnostics, record, "methodology", `${field}.methodology`, EDITORIAL_LIMITS.maxString, editionTag, base.id || undefined);
    const referenceDate = optString(diagnostics, record, "referenceDate", `${field}.referenceDate`, 40, editionTag, base.id || undefined);
    return { ...base, kind: "recall" as const, format: formatRaw === "ranked" ? "ranked" as const : "bounded" as const, answers,
      ...(scope !== undefined ? { scope } : {}), ...(ties !== undefined ? { ties } : {}),
      ...(methodology !== undefined ? { methodology } : {}), ...(referenceDate !== undefined ? { referenceDate } : {}) };
  });
  let finalFive: FinalFiveEdition = { id: "", kind: "finalFive", category: "", prompt: "", sources: [], statements: [] };
  const ffRaw = stagesRaw.finalFive;
  if (!isRecord(ffRaw)) {
    diag(diagnostics, "error", "invalid-type", "stages.finalFive", "stages.finalFive must be an object.", editionTag);
  } else {
    const base = decChallengeBase(diagnostics, ffRaw, "stages.finalFive", editionTag);
    const statements = decArray(diagnostics, ffRaw, "statements", "stages.finalFive.statements", EDITORIAL_LIMITS.maxStatements, editionTag, base.id || undefined).map((st, j) => {
      const at = `stages.finalFive.statements[${j}]`;
      if (!isRecord(st)) { diag(diagnostics, "error", "invalid-type", at, `Expected an object at ${at}.`, editionTag, base.id || undefined); return { id: "", text: "", true: false, explanation: "" }; }
      if (typeof st.true !== "boolean") diag(diagnostics, "error", "invalid-type", `${at}.true`, `Expected a boolean at ${at}.true.`, editionTag, base.id || undefined);
      return {
        id: decString(diagnostics, st, "id", `${at}.id`, EDITORIAL_LIMITS.maxId, editionTag, base.id || undefined),
        text: decString(diagnostics, st, "text", `${at}.text`, EDITORIAL_LIMITS.maxString, editionTag, base.id || undefined),
        true: st.true === true,
        explanation: decString(diagnostics, st, "explanation", `${at}.explanation`, EDITORIAL_LIMITS.maxExplanation, editionTag, base.id || undefined),
      };
    });
    finalFive = { ...base, kind: "finalFive" as const, statements };
  }
  if (diagnostics.some((d) => d.severity === "error")) return { diagnostics: withVersion(diagnostics) };
  const edition: Edition = {
    date, version, rulesVersion, status,
    approvedAt: typeof approvedAtRaw === "string" ? approvedAtRaw : null,
    approvedBy: typeof approvedByRaw === "string" ? approvedByRaw : null,
    ...(typeof input.current === "boolean" ? { current: input.current } : {}),
    ...(typeof input.reserve === "boolean" ? { reserve: input.reserve } : {}),
    ...(BANDS.includes(bandRaw as DifficultyBand) ? { difficultyBand: bandRaw as DifficultyBand } : {}),
    stages: { impossible, recall, finalFive },
  };
  return { edition, diagnostics };
}

const nonEmpty = (value: string) => value.trim().length > 0;

function validateSources(into: Collector, challengeId: string, fieldBase: string, sources: EditorialSource[], editionTag: string) {
  if (sources.length === 0) {
    diag(into, "error", "missing-sources", `${fieldBase}.sources`, `Challenge ${challengeId} has no supporting sources.`, editionTag, challengeId);
    return;
  }
  sources.forEach((source, i) => {
    const at = `${fieldBase}.sources[${i}]`;
    if (!nonEmpty(source.label)) diag(into, "error", "missing-source-label", `${at}.label`, "Source label is required.", editionTag, challengeId);
    if (!source.url) diag(into, "error", "missing-source-url", `${at}.url`, "A source URL is required.", editionTag, challengeId);
    else {
      let ok = false;
      try { ok = new URL(source.url).protocol === "https:"; } catch { ok = false; }
      if (!ok) diag(into, "error", "invalid-source-url", `${at}.url`, "Source URL must be a valid HTTPS URL.", editionTag, challengeId);
    }
    if (!source.accessedAt) diag(into, "error", "missing-source-access-date", `${at}.accessedAt`, "Source access date is required.", editionTag, challengeId);
    else if (!validCalendarDate(source.accessedAt)) diag(into, "error", "invalid-source-access-date", `${at}.accessedAt`, "Source access date must be a real calendar date.", editionTag, challengeId);
    if (!source.snapshot && !source.publishedAt)
      diag(into, "review", "missing-source-snapshot", `${at}.snapshot`, "Neither a snapshot nor a publication/reference date is recorded for this source.", editionTag, challengeId);
    else {
      if (source.snapshot && !validCalendarDate(source.snapshot)) diag(into, "error", "invalid-source-date", `${at}.snapshot`, "Source snapshot must be a real calendar date.", editionTag, challengeId);
      if (source.publishedAt && !validCalendarDate(source.publishedAt)) diag(into, "error", "invalid-source-date", `${at}.publishedAt`, "Source publication date must be a real calendar date.", editionTag, challengeId);
    }
  });
}

function scanPlaceholders(into: Collector, edition: Edition, official: boolean) {
  const severity: DiagnosticSeverity = official ? "error" : "review";
  const scan = (value: string, field: string, challengeId?: string) => {
    if (PLACEHOLDER_MARKERS.test(value))
      diag(into, severity, "placeholder-content", field, `Placeholder or synthetic marker text found at ${field}; official records must contain final authored content.`, edition.date ?? "unscheduled", challengeId);
  };
  const scanChallenge = (id: string, prompt: string, category: string) => { scan(prompt, "prompt", id); scan(category, "category", id); };
  for (const q of edition.stages.impossible) {
    scanChallenge(q.id, q.prompt, q.category);
    q.options.forEach((o, i) => { scan(o.text, `options[${i}].text`, q.id); scan(o.explanation, `options[${i}].explanation`, q.id); });
    q.sources.forEach((s, i) => scan(s.label, `sources[${i}].label`, q.id));
  }
  for (const q of edition.stages.recall) {
    scanChallenge(q.id, q.prompt, q.category);
    q.answers.forEach((a, i) => { scan(a.text, `answers[${i}].text`, q.id); a.aliases.forEach((alias, k) => scan(alias, `answers[${i}].aliases[${k}]`, q.id)); });
    q.sources.forEach((s, i) => scan(s.label, `sources[${i}].label`, q.id));
  }
  const ff = edition.stages.finalFive;
  scanChallenge(ff.id, ff.prompt, ff.category);
  ff.statements.forEach((s, i) => { scan(s.text, `statements[${i}].text`, ff.id); scan(s.explanation, `statements[${i}].explanation`, ff.id); });
  ff.sources.forEach((s, i) => scan(s.label, `sources[${i}].label`, ff.id));
}

export function validateEdition(edition: Edition, options?: { official?: boolean }): EditorialDiagnostic[] {
  const into: Collector = [];
  const tag = edition.date ?? "unscheduled";
  const official = options?.official ?? edition.status !== "draft";
  if (edition.date === null) {
    if (!edition.reserve)
      diag(into, "error", "invalid-date", "date", "A non-reserve edition must carry an assigned UTC date.", tag);
  } else if (!puzzleDate(edition.date)) {
    diag(into, "error", "invalid-date", "date", `"${edition.date}" is not a real UTC calendar date (YYYY-MM-DD).`, tag);
  }
  if (edition.reserve && edition.date !== null)
    diag(into, "error", "reserve-has-date", "date", "Reserve editions are unscheduled (date null) until manual assignment creates a dated non-reserve version.", tag);
  if (edition.current && edition.status !== "approved")
    diag(into, "error", "invalid-lifecycle-transition", "current", "Only an approved edition may be current; drafts and withdrawn editions cannot be current.", tag);
  if (edition.current && edition.reserve)
    diag(into, "error", "invalid-lifecycle-transition", "current", "An unscheduled reserve cannot be the current edition for any date.", tag);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(edition.version))
    diag(into, "error", "invalid-version", "version", "Edition version must be a short stable identifier.", tag);
  if (edition.rulesVersion !== productionRulesVersion)
    diag(into, "error", "unsupported-rules-version", "rulesVersion", `Unsupported rules version "${edition.rulesVersion}"; expected "${productionRulesVersion}".`, tag);
  if (edition.status === "approved" || edition.status === "withdrawn") {
    if (!edition.approvedAt || !validCalendarDate(edition.approvedAt))
      diag(into, "error", "missing-approval", "approvedAt", "Approved editions require a valid approvedAt timestamp from explicit human approval.", tag);
    if (!edition.approvedBy || !nonEmpty(edition.approvedBy) || edition.approvedBy.includes("@"))
      diag(into, "error", "missing-approval", "approvedBy", "Approved editions require a non-sensitive approvedBy editorial identifier (no contact details).", tag);
  } else if (edition.approvedAt || edition.approvedBy) {
    diag(into, "review", "approval-fields-on-draft", "approvedAt", "Draft carries approval fields; validation does not infer approval from them.", tag);
  }

  const { impossible, recall, finalFive } = edition.stages;
  if (impossible.length !== 2) diag(into, "error", "invalid-stage-count", "stages.impossible", "Exactly two Base Camp categories are required.", tag);
  if (recall.length !== 2) diag(into, "error", "invalid-stage-count", "stages.recall", "Exactly two Ridge categories are required.", tag);
  const challengeIds = [...impossible.map((q) => q.id), ...recall.map((q) => q.id), finalFive.id];
  if (new Set(challengeIds).size !== challengeIds.length)
    diag(into, "error", "duplicate-challenge-id", "stages", "Challenge identifiers must be unique across the edition.", tag);
  for (const [label, group] of [["Base Camp", impossible], ["Ridge", recall]] as const) {
    if (new Set(group.map((q) => q.category)).size !== group.length && group.length > 1)
      diag(into, "error", "duplicate-category", "stages", `${label} categories must be distinct.`, tag);
  }
  const checkCommon = (id: string, prompt: string, category: string, field: string) => {
    if (!nonEmpty(id)) diag(into, "error", "empty-field", `${field}.id`, "Challenge id is required.", tag);
    if (!nonEmpty(category)) diag(into, "error", "empty-field", `${field}.category`, "Category is required.", tag, id || undefined);
    if (!nonEmpty(prompt)) diag(into, "error", "empty-field", `${field}.prompt`, "Prompt is required.", tag, id || undefined);
  };

  impossible.forEach((q, i) => {
    const field = `stages.impossible[${i}]`;
    checkCommon(q.id, q.prompt, q.category, field);
    validateSources(into, q.id, field, q.sources, tag);
    if (q.options.length !== 3)
      diag(into, "error", "invalid-option-count", `${field}.options`, "Each Base question requires exactly three options.", tag, q.id);
    const counts = { correct: 0, plausibleWrong: 0, impossible: 0 };
    q.options.forEach((o) => { counts[o.classification] += 1; });
    if (counts.correct !== 1 || counts.plausibleWrong !== 1 || counts.impossible !== 1)
      diag(into, "error", "invalid-classifications", `${field}.options`, "Exactly one correct, one plausibleWrong and one impossible option are required.", tag, q.id);
    if (new Set(q.options.map((o) => o.id)).size !== q.options.length)
      diag(into, "error", "duplicate-option-id", `${field}.options`, "Option identifiers must be distinct.", tag, q.id);
    q.options.forEach((o, j) => {
      if (!nonEmpty(o.id)) diag(into, "error", "empty-field", `${field}.options[${j}].id`, "Option id is required.", tag, q.id);
      if (!nonEmpty(o.text)) diag(into, "error", "empty-field", `${field}.options[${j}].text`, "Option text is required.", tag, q.id);
      if (!nonEmpty(o.explanation)) diag(into, "error", "empty-field", `${field}.options[${j}].explanation`, "Option explanation is required.", tag, q.id);
    });
  });

  recall.forEach((q, i) => {
    const field = `stages.recall[${i}]`;
    checkCommon(q.id, q.prompt, q.category, field);
    validateSources(into, q.id, field, q.sources, tag);
    if (!q.scope || !nonEmpty(q.scope))
      diag(into, "error", "missing-scope", `${field}.scope`, "Recall questions require an explicit eligibility scope.", tag, q.id);
    if (q.format === "ranked") {
      if (!q.ties || !nonEmpty(q.ties)) diag(into, "error", "missing-ranked-metadata", `${field}.ties`, "Ranked questions require tie treatment metadata.", tag, q.id);
      if (!q.methodology || !nonEmpty(q.methodology)) diag(into, "error", "missing-ranked-metadata", `${field}.methodology`, "Ranked questions require ranking methodology metadata.", tag, q.id);
      if (!q.referenceDate || !validCalendarDate(q.referenceDate)) diag(into, "error", "missing-ranked-metadata", `${field}.referenceDate`, "Ranked questions require a valid reference date.", tag, q.id);
    }
    if (q.answers.length < 15)
      diag(into, "error", "insufficient-recall-pool", `${field}.answers`, `Ridge requires at least 15 eligible canonical answers; found ${q.answers.length}.`, tag, q.id);
    if (new Set(q.answers.map((a) => a.id)).size !== q.answers.length)
      diag(into, "error", "duplicate-answer-id", `${field}.answers`, "Canonical answer identifiers must be distinct.", tag, q.id);
    const keys = new Map<string, string>();
    const register = (form: string, answerId: string, formField: string, isAlias: boolean) => {
      const key = normalizeRecallKey(form);
      if (!key) { diag(into, "error", "invalid-answer-key", formField, `Answer form "${form}" has no valid matching key.`, tag, q.id); return; }
      const existing = keys.get(key);
      if (existing !== undefined) {
        if (existing === answerId) diag(into, "error", "redundant-alias", formField, `Alias "${form}" redundantly duplicates answer ${answerId}.`, tag, q.id);
        else diag(into, "error", "alias-collision", formField, `Form "${form}" collides across canonical answers ${existing} and ${answerId}.`, tag, q.id);
      } else keys.set(key, answerId);
      void isAlias;
    };
    q.answers.forEach((a, j) => {
      if (!nonEmpty(a.id)) diag(into, "error", "empty-field", `${field}.answers[${j}].id`, "Answer id is required.", tag, q.id);
      if (!nonEmpty(a.text)) diag(into, "error", "empty-field", `${field}.answers[${j}].text`, "Answer text is required.", tag, q.id);
      register(a.text, a.id, `${field}.answers[${j}].text`, false);
      a.aliases.forEach((alias, k) => register(alias, a.id, `${field}.answers[${j}].aliases[${k}]`, true));
    });
  });

  {
    const field = "stages.finalFive";
    checkCommon(finalFive.id, finalFive.prompt, finalFive.category, field);
    validateSources(into, finalFive.id, field, finalFive.sources, tag);
    if (finalFive.statements.length !== 10)
      diag(into, "error", "invalid-statement-count", `${field}.statements`, "Summit requires exactly ten statements.", tag, finalFive.id);
    const trueCount = finalFive.statements.filter((s) => s.true).length;
    if (trueCount !== 5)
      diag(into, "error", "invalid-truth-count", `${field}.statements`, `Summit requires exactly five true statements; found ${trueCount}.`, tag, finalFive.id);
    if (new Set(finalFive.statements.map((s) => s.id)).size !== finalFive.statements.length)
      diag(into, "error", "duplicate-statement-id", `${field}.statements`, "Statement identifiers must be distinct.", tag, finalFive.id);
    finalFive.statements.forEach((s, j) => {
      if (!nonEmpty(s.id)) diag(into, "error", "empty-field", `${field}.statements[${j}].id`, "Statement id is required.", tag, finalFive.id);
      if (!nonEmpty(s.text)) diag(into, "error", "empty-field", `${field}.statements[${j}].text`, "Statement text is required.", tag, finalFive.id);
      if (!nonEmpty(s.explanation)) diag(into, "error", "empty-field", `${field}.statements[${j}].explanation`, "Statement explanation is required.", tag, finalFive.id);
    });
  }
  scanPlaceholders(into, edition, official);
  return edition.version ? into.map((d) => (d.version ? d : { ...d, version: edition.version })) : into;
}

const stable = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (isRecord(value)) return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
};
export function canonicalEditionJson(edition: Edition): string { return stable(edition); }
export function editionKey(edition: Pick<Edition, "date" | "version">): string { return `${edition.date}@${edition.version}`; }

export function challengeFingerprint(challenge: ImpossibleEdition | RecallEdition | FinalFiveEdition): string {
  const prompt = normalizeRecallKey(challenge.prompt) || challenge.prompt.trim().toLowerCase();
  if (challenge.kind === "impossible") {
    const options = challenge.options.map((o) => `${normalizeRecallKey(o.text)}|${o.classification}`).sort().join(";");
    return `impossible|${prompt}|${options}`;
  }
  if (challenge.kind === "recall") {
    const answers = challenge.answers.map((a) => normalizeRecallKey(a.text) || a.text.trim().toLowerCase()).sort().join(";");
    return `recall|${prompt}|${answers}`;
  }
  const statements = challenge.statements.map((s) => `${normalizeRecallKey(s.text) || s.text.trim().toLowerCase()}|${s.true}`).sort().join(";");
  return `finalFive|${prompt}|${statements}`;
}

/** Immutable projection: everything except the publication-lifecycle fields
 * `current` and `status`, whose explicit transitions (supersede, withdraw,
 * activate) are permitted without rewriting content. Date, version, rules
 * version, approval provenance, reserve flag and all challenge content are
 * protected. Comparison is only meaningful against an authoritative prior
 * manifest (the baseline supplied by the operator), never self-derived. */
export function immutableEditionJson(edition: Edition): string {
  const { current: _current, status: _status, ...immutable } = edition;
  return stable(immutable);
}

export function validateAgainstBaseline(current: readonly Edition[], baseline: readonly Edition[]): EditorialDiagnostic[] {
  const into: Collector = [];
  const currentByKey = new Map(current.map((e) => [editionKey(e), e]));
  for (const prior of baseline) {
    const edition = currentByKey.get(editionKey(prior));
    const tag = prior.date ?? "unscheduled";
    if (!edition) {
      if (prior.status === "approved" || prior.status === "withdrawn") {
        diag(into, "error", "deleted-version", "version", `Edition ${editionKey(prior)} is missing from the manifest; approved and withdrawn versions must be preserved.`, tag, undefined);
        into.at(-1)!.version = prior.version;
      }
      continue;
    }
    if (immutableEditionJson(edition) !== immutableEditionJson(prior))
      diag(into, "error", "immutable-version-changed", "version", `Edition ${editionKey(prior)} differs from its immutable prior record; corrections require a new version.`, tag, undefined);
    if ((prior.status === "approved" || prior.status === "withdrawn") && edition.status === "draft")
      diag(into, "error", "invalid-lifecycle-transition", "status", `Edition ${editionKey(prior)} cannot revert from ${prior.status} to draft.`, tag);
    if (prior.status === "approved" && edition.status === "withdrawn" && edition.current)
      diag(into, "error", "invalid-lifecycle-transition", "current", `Withdrawn edition ${editionKey(prior)} cannot remain current.`, tag);
    for (let i = into.length - 1; i >= 0 && into[i].version === undefined; i--) into[i].version = prior.version;
  }
  return into;
}

export type ScheduleSummary = {
  scheduledDates: string[]; gaps: string[]; approvedCount: number; reserveCount: number; draftCount: number;
};
export function summarizeSchedule(editions: readonly Edition[]): ScheduleSummary {
  const approved = editions.filter((e) => e.status === "approved");
  // Coverage means an eligible current edition exists for the date:
  // superseded-only, withdrawn and reserve dates do not count.
  const scheduled = [...new Set(approved.filter((e) => !e.reserve && e.current && e.date !== null).map((e) => e.date as string))].sort();
  const gaps: string[] = [];
  if (scheduled.length > 1) {
    const present = new Set(scheduled);
    const start = Date.parse(`${scheduled[0]}T00:00:00.000Z`);
    const end = Date.parse(`${scheduled.at(-1)}T00:00:00.000Z`);
    for (let t = start; t <= end; t += 86_400_000) {
      const day = new Date(t).toISOString().slice(0, 10);
      if (!present.has(day)) gaps.push(day);
    }
  }
  return {
    scheduledDates: scheduled, gaps,
    approvedCount: approved.length,
    reserveCount: approved.filter((e) => e.reserve).length,
    draftCount: editions.filter((e) => e.status === "draft").length,
  };
}

export function validateManifest(inputs: readonly unknown[], options?: { baseline?: readonly unknown[]; inventoryCheck?: boolean }): { editions: Edition[]; diagnostics: EditorialDiagnostic[] } {
  const diagnostics: Collector = [];
  if (inputs.length > EDITORIAL_LIMITS.maxEditions)
    diag(diagnostics, "error", "collection-too-large", "editions", `Manifest exceeds ${EDITORIAL_LIMITS.maxEditions} editions.`);
  const editions: Edition[] = [];
  inputs.forEach((input, i) => {
    const { edition, diagnostics: decodeDiags } = decodeEdition(input);
    for (const d of decodeDiags) diagnostics.push(d.edition ? d : { ...d, edition: `#${i + 1}` });
    if (edition) {
      editions.push(edition);
      diagnostics.push(...validateEdition(edition));
    }
  });
  // Duplicate publication keys and multiple current editions per date.
  const byKey = new Map<string, number>();
  for (const e of editions) byKey.set(editionKey(e), (byKey.get(editionKey(e)) ?? 0) + 1);
  for (const [key, count] of byKey) if (count > 1) {
    diag(diagnostics, "error", "duplicate-edition-key", "version", `Duplicate publication key ${key}.`, key.split("@")[0]);
    diagnostics.at(-1)!.version = key.split("@")[1];
  }
  const byDate = new Map<string, Edition[]>();
  for (const e of editions) {
    if (e.date === null) continue;
    byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  }
  for (const [date, group] of byDate) {
    const currents = group.filter((e) => e.status === "approved" && e.current);
    if (currents.length > 1)
      diag(diagnostics, "error", "multiple-current-editions", "current", `Date ${date} has multiple current approved editions.`, date);
    if (currents.length === 0 && group.some((e) => e.status === "approved"))
      diag(diagnostics, "review", "no-current-edition", "current", `Date ${date} has approved editions but none marked current.`, date);
  }
  // Identical-challenge cooldown (180 days) across different dates, and
  // overlapping Recall answer sets as review diagnostics.
  const published = editions.filter((e) => e.status === "approved" && !e.reserve && e.date !== null);
  type Seen = { edition: Edition; challengeId: string };
  const fingerprints = new Map<string, Seen[]>();
  const recallKeys = new Map<string, { edition: Edition; challengeId: string }[]>();
  for (const edition of published) {
    const challenges = [...edition.stages.impossible, ...edition.stages.recall, edition.stages.finalFive];
    for (const challenge of challenges) {
      const fp = challengeFingerprint(challenge);
      fingerprints.set(fp, [...(fingerprints.get(fp) ?? []), { edition, challengeId: challenge.id }]);
      if (challenge.kind === "recall") {
        for (const answer of challenge.answers) {
          const key = normalizeRecallKey(answer.text);
          if (key) recallKeys.set(key, [...(recallKeys.get(key) ?? []), { edition, challengeId: challenge.id }]);
        }
      }
    }
  }
  for (const group of fingerprints.values()) {
    const sorted = [...group].sort((a, b) => String(a.edition.date).localeCompare(String(b.edition.date)));
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1], curr = sorted[i];
      const days = Math.round((Date.parse(`${curr.edition.date}T00:00:00.000Z`) - Date.parse(`${prev.edition.date}T00:00:00.000Z`)) / 86_400_000);
      if (days > 0 && days < 180) {
        diag(diagnostics, "error", "cooldown-violation", "stages", `Challenge ${curr.challengeId} is identical to ${prev.challengeId} published ${days} days earlier on ${prev.edition.date} (180-day cooldown).`, curr.edition.date as string, curr.challengeId);
        diagnostics.at(-1)!.version = curr.edition.version;
      }
    }
  }
  const overlapSeen = new Set<string>();
  for (const [key, uses] of recallKeys) {
    const distinct = [...new Map(uses.map((u) => [`${u.edition.date}@${u.challengeId}`, u])).values()]
      .filter((u) => u.edition.status === "approved" && !u.edition.reserve);
    for (let i = 0; i < distinct.length; i++) for (let j = i + 1; j < distinct.length; j++) {
      if (distinct[i].edition.date === distinct[j].edition.date) continue;
      const pair = `${distinct[i].edition.date}/${distinct[i].challengeId}::${distinct[j].edition.date}/${distinct[j].challengeId}`;
      if (overlapSeen.has(pair)) continue;
      overlapSeen.add(pair);
      diag(diagnostics, "review", "overlapping-recall-answers", "stages.recall", `Recall answers overlap ("${key}") between ${distinct[i].challengeId} (${distinct[i].edition.date}) and ${distinct[j].challengeId} (${distinct[j].edition.date}); editorial review.`, distinct[j].edition.date as string, distinct[j].challengeId);
      diagnostics.at(-1)!.version = distinct[j].edition.version;
    }
  }
  if (options?.baseline) {
    const baselineEditions: Edition[] = [];
    for (const input of options.baseline) {
      const { edition } = decodeEdition(input);
      if (edition) baselineEditions.push(edition);
    }
    diagnostics.push(...validateAgainstBaseline(editions, baselineEditions));
  }
  if (options?.inventoryCheck !== false && published.length > 0) {
    const summary = summarizeSchedule(editions);
    if (summary.scheduledDates.length < 14 || summary.reserveCount < 3)
      diag(diagnostics, "review", "low-inventory", "editions", `Launch inventory target is 14 scheduled + 3 reserve Mountains; found ${summary.scheduledDates.length} scheduled dates and ${summary.reserveCount} reserves.`);
  }
  return { editions, diagnostics };
}
