# DailyPeak — Answer Matching

**Document:** `07-answer-matching.md`  
**Version:** 1.0  
**Status:** Product specification; numerical targets and implementation
choices provisional unless explicitly approved.  
**Index:** [README](README.md)

## Contract

Single text input, suggest-and-confirm. Player types, input normalises,
a credible unique match may appear, Enter/tap confirms, accepted answer
fills ranked slot and clears input. No automatic submission. A
suggestion is not a score. No arbitrary prefix autocomplete or list of
possible answers. Environmental typing feedback independent of match
status.

## Matching order

Exact canonical, exact curated alias, safe normalised match,
conservative fuzzy match. Casefold, diacritics, punctuation and
whitespace handling; only ignore articles/plurals when safe and
explicitly validated. Do not blindly strip trailing s. Maximum edit
distance by normalised length: 1–4 zero, 5–7 one, 8+ two. These are
ceilings, not guaranteed acceptance; require credible completeness and
unique match. Short abbreviations require explicit aliases. Exact
matches outrank fuzzy; ambiguous inputs ask “Be more specific” without
exposing candidates. Prefix collisions (Iron Man / Iron Man 2) never
auto-submit. Duplicate detection includes aliases of found answers;
never remap duplicate to another answer.

## Alias policy

Canonical answer plus common abbreviations, nicknames, regional names,
transliterations, shortened titles and legitimate spelling variants.
Validate collisions across all ten answers. Reject overly broad aliases.
Example VW Golf / Golf only where unambiguous. Confirmed answers
irreversible in normal play; report disputes after run.

## Feedback and privacy

Incorrect: neutral feedback, no points deducted, input remains editable,
timer continues. Duplicate: Already found, no points. Ambiguous: request
specificity. Near-miss reporting includes puzzle/list, submitted answer,
optional expected answer and explanation. Raw rejected input can contain
personal data; minimise collection, disclose retention, avoid unrelated
keystrokes, restrict access. No automatic answer-key updates. Editor
verifies corrections; recalculate only with reliable records, otherwise
flag affected rankings.

## Acceptance

Test accents, punctuation, aliases, short names, collisions,
exact-vs-fuzzy, duplicate, unrelated words, long input, rapid Enter,
deadline, IME composition and malicious strings. Matching should feel
instantaneous on mobile. Fuzzy thresholds and suggestion design require
empirical false-positive/negative testing.

## Related specifications

See the [documentation index](README.md) for owning documents and
dependencies. Core gameplay owns scoring and timing; accessibility owns
mode exceptions; roadmap owns release scope.
