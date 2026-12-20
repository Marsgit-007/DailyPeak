import { normalizeRecallKey, type Recall } from "./daily";
import type { Resolution } from "./run";

type RecallAnswer = Recall["answers"][number];

const uniqueIds = (ids: readonly string[]) => [...new Set(ids)];

/**
 * Exact Recall matching at lock time. A guess earns credit only when its
 * normalized key (see normalizeRecallKey in daily.ts) equals the normalized
 * key of a canonical answer or an explicitly curated alias. There is no fuzzy
 * matching, edit distance, spelling correction, plural inference or numeric
 * approximation. Cross-ID key collisions fail closed before any credit, even
 * for a raw exact spelling. Submitted spelling and order are preserved; the
 * first match to a canonical ID is correct and later matches are duplicate.
 * Unmatched, invalid and ambiguous guesses are incorrect without candidate
 * information.
 */
export function matchRecallAnswers(answers: readonly RecallAnswer[],
  guesses: readonly string[]): Resolution[] {
  const prepared = answers.map((answer) => ({
    id: answer.id,
    keys: [answer.text, ...answer.aliases].map(normalizeRecallKey),
  }));
  const seen = new Set<string>();

  return guesses.map((value) => {
    const incorrect: Resolution = { value, classification: "incorrect" };
    const key = normalizeRecallKey(value);
    if (key === "") return incorrect;
    const matchIds = uniqueIds(
      prepared.filter((answer) => answer.keys.includes(key)).map((answer) => answer.id));
    if (matchIds.length !== 1) return incorrect;
    const id = matchIds[0];
    const classification = seen.has(id) ? "duplicate" : "correct";
    seen.add(id);
    return { value, id, classification };
  });
}
