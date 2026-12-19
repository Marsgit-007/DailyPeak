# DailyPeak — Data Model

**Version:** 2.0  
**Status:** Gameplay formats approved; numerical balance and unresolved rule defaults proposed.

## Logical entities
- Mountain: ID, UTC date, number, version, two Base IDs, two Ridge IDs, Summit ID, environment seed/scenario, publication status.
- Challenge: ID/version, discriminated type impossible/recall/finalFive, genre, title, scope, difficulty, sources, reference date, explanations, editorial status.
- Base option: ID, text, classification correct/plausibleWrong/impossible, explanation, source.
- Ridge answer: ID, canonical, aliases, optional rank/value, source; challenge has exhaustive set and cap.
- Summit statement: ID, text, truth boolean, explanation, source.
- Attempt: anonymous ID, Mountain/version, mode/ruleset, route, stage, deadline, draft chips/selected IDs, lock timestamp, stage results, bank, terminal outcome, total, idempotency key.
- Stage result: submitted IDs/text as appropriate, resolved answer IDs, classifications, correct/wrong/duplicate counts, net, pass, bank, elapsed time, reveal cursor; unreached distinct from zero.
- Ghost: stage-relative public events, net progress, outcomes, bank, no answer identities or draft text.
- Challenge link, correction, player preferences/history, league: opaque IDs, version, access and retention metadata.

## Constraints and lifecycle
Validate 2/2/1, exactly three Base classifications, exactly ten Summit statements/five true, unique Ridge IDs and aliases, max guesses/selections, score ranges 1/10/5, Rope only Ridge to Summit, immutable locks, versioned rules. Persist atomically, deduplicate official result, separate practice/accessibility. Future content private; minimise rejected text; no raw guesses in public payloads. Legacy /30 attempts remain versioned and never mix rankings with /16.

See [documentation index](README.md). Core Gameplay owns rules.
