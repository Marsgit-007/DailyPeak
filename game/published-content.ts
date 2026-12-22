// Server-only publication lookup (D06). This module reads the publication
// manifest from disk at runtime via node:fs, so it can never be bundled into
// a Client Component: importing it from client code fails the build rather
// than leaking unpublished content. It is imported only by server code
// (Prompt 004 route handlers / Server Components) and offline tooling.
// Prompt 004 owns actual attempt authorization; this module only establishes
// UTC eligibility and immutable version lookup.
import { readFileSync } from "node:fs";
import path from "node:path";
import { dailyIdentity, puzzleDate, type DailyMountain, type FinalFive, type Impossible, type Recall } from "./daily";
import { decodeEdition, validateEdition, validateManifest, type Edition, type RecallEdition } from "./editorial";

export type PublicationWindow = { today: string; previousDay: string };

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

export function publicationWindow(now: Date): PublicationWindow {
  const today = dayOf(now);
  const [year, month, day] = today.split("-").map(Number);
  const previousDay = dayOf(new Date(Date.UTC(year, month - 1, day - 1)));
  return { today, previousDay };
}

function lookupBlocked(diagnostics: readonly { severity: string; edition?: string }[], date: string): boolean {
  return diagnostics.some((d) =>
    d.severity === "error" &&
    !(d.edition !== undefined && d.edition !== date && Boolean(puzzleDate(d.edition))));
}

function loadManifest(override?: unknown): unknown {
  if (override !== undefined) return override;
  try {
    const raw = readFileSync(path.join(process.cwd(), "content", "published-editions.json"), "utf8");
    return JSON.parse(raw) as unknown;
  } catch {
    return [];
  }
}

const cleanSources = (sources: Edition["stages"]["impossible"][number]["sources"]) =>
  sources.map((s) => ({ label: s.label, ...(s.url ? { url: s.url } : {}), ...(s.snapshot ? { snapshot: s.snapshot } : {}) }));

function toMountain(edition: Edition): DailyMountain {
  const identity = dailyIdentity(new Date(`${edition.date}T00:00:00.000Z`));
  const impossible: Impossible[] = edition.stages.impossible.map((q) => ({
    kind: "impossible", id: q.id, category: q.category, prompt: q.prompt,
    sources: cleanSources(q.sources),
    options: q.options.map((o) => ({ ...o })),
  }));
  const recall: Recall[] = edition.stages.recall.map((q: RecallEdition) => ({
    kind: "recall", id: q.id, category: q.category, prompt: q.prompt, format: q.format,
    sources: cleanSources(q.sources),
    answers: q.answers.map((a) => ({ id: a.id, text: a.text, aliases: [...a.aliases] })),
  }));
  const finalFive: FinalFive = {
    kind: "finalFive", id: edition.stages.finalFive.id,
    category: edition.stages.finalFive.category, prompt: edition.stages.finalFive.prompt,
    sources: cleanSources(edition.stages.finalFive.sources),
    statements: edition.stages.finalFive.statements.map((s) => ({ ...s })),
  };
  return {
    ...identity, schema: 1, version: edition.version, publication: "published",
    stages: {
      impossible: [impossible[0], impossible[1]] as unknown as DailyMountain["stages"]["impossible"],
      recall: [recall[0], recall[1]] as unknown as DailyMountain["stages"]["recall"],
      finalFive,
    },
  };
}

/**
 * Resolve the published edition for a UTC date as of `now`.
 * Only today and the immediately preceding UTC day are eligible: today for
 * normal publication (its single current approved version), yesterday for
 * recovery of an already-started expedition (its current version, or an
 * explicitly requested immutable previous version). Future, unapproved,
 * invalid, withdrawn, reserve, out-of-window and absent editions all return
 * null — never a substitute. The optional manifest override exists for
 * deterministic offline tests; production callers omit it.
 *
 * Failure policy: the whole manifest is validated with the shared editorial
 * validator first. A publication-blocking error makes the lookup return
 * null for both default and explicit-version requests unless it is reliably
 * attributed to a different valid UTC date: errors for the requested date
 * (duplicate keys, multiple currents, cooldown violations, malformed
 * records for that date, per-edition errors) block, and so do manifest-wide
 * or otherwise unattributable errors (no edition, a non-date tag such as an
 * index placeholder or "unscheduled", or an invalid date string), which are
 * handled conservatively rather than ignored. An error reliably attributed
 * only to an unrelated valid date does not block this date. Actual player
 * attempt authorization remains Prompt 004's job.
 */
export function publishedEdition(date: string, now: Date, version?: string, manifestOverride?: unknown): DailyMountain | null {
  if (!puzzleDate(date)) return null;
  const { today, previousDay } = publicationWindow(now);
  if (date !== today && date !== previousDay) return null;
  const raw = loadManifest(manifestOverride);
  if (!Array.isArray(raw)) return null;
  const { diagnostics } = validateManifest(raw, { inventoryCheck: false });
  if (lookupBlocked(diagnostics, date)) return null;
  const eligible: Edition[] = [];
  for (const input of raw) {
    const { edition } = decodeEdition(input);
    if (!edition || edition.date !== date || edition.status !== "approved" || edition.reserve) continue;
    if (validateEdition(edition).some((d) => d.severity === "error")) continue;
    eligible.push(edition);
  }
  if (version !== undefined) {
    const found = eligible.find((e) => e.version === version);
    return found ? toMountain(found) : null;
  }
  const currents = eligible.filter((e) => e.current);
  return currents.length === 1 ? toMountain(currents[0]) : null;
}

/**
 * Versions of every eligible released edition for a date inside the
 * publication window, oldest approval first. Used by the server page to
 * build the bounded today/yesterday payload so a pinned older version can
 * be restored after supersession. Returns [] when the date is out of
 * window or blocked by the same manifest diagnostics as publishedEdition.
 */
export function releasedVersions(date: string, now: Date, manifestOverride?: unknown): string[] {
  if (!puzzleDate(date)) return [];
  const { today, previousDay } = publicationWindow(now);
  if (date !== today && date !== previousDay) return [];
  const raw = loadManifest(manifestOverride);
  if (!Array.isArray(raw)) return [];
  const { diagnostics } = validateManifest(raw, { inventoryCheck: false });
  if (lookupBlocked(diagnostics, date)) return [];
  const versions = new Map<string, string>();
  for (const input of raw) {
    const { edition } = decodeEdition(input);
    if (!edition || edition.date !== date || edition.status !== "approved" || edition.reserve) continue;
    if (validateEdition(edition).some((d) => d.severity === "error")) continue;
    versions.set(edition.version, edition.approvedAt ?? "");
  }
  return [...versions.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]))
    .map(([version]) => version);
}
