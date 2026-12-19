# DailyPeak — Answer Matching

**Version:** 2.0  
**Status:** Gameplay formats approved; numerical balance and unresolved rule defaults proposed.

## Ridge-only matching
Free text is used only at Ridge. Enter/tap adds a neutral guess chip; no suggestion-and-confirm, autocomplete, rank reveal or correctness cue. Allow edit/remove until lock. At lock evaluate exact canonical, exact curated alias, safe normalization, conservative unique fuzzy match. Casefold, accents, punctuation and whitespace; articles/plurals only when explicitly safe. Edit-distance ceilings 1–4:0, 5–7:1, 8+:2; credible complete input required. Ambiguous/unmatched counts wrong unless editorial rules establish acceptance; never reveal candidates during play. Canonical duplicates score zero, not wrong; obvious identical strings can be blocked without consulting answer key. Keep first occurrence. Reveal canonical label and submitted spelling where useful. Base and Summit use option IDs, not matching.

## Editorial and privacy
Validate aliases across entire accepted set, including open sets larger than ten; common abbreviations, regional names and transliterations. No blind trailing-s stripping. Report disputes after run; restrict raw rejected text retention, no keystroke logs. Human review, version corrections, recalculate only with reliable records.

## Acceptance
Test collisions, aliases, duplicates, ambiguous guesses, unrelated strings, IME, deadline, rapid Enter, edit/remove and malicious text. No validity leaks through UI, audio, environment or response timing. Verify false positives/negatives before competitive launch.

See [documentation index](README.md). Core Gameplay owns rules.
