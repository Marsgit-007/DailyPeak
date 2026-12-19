# DailyPeak — Data Model

**Document:** `14-data-model.md`  
**Version:** 1.0  
**Status:** Product specification; numerical targets and implementation
choices provisional unless explicitly approved.  
**Index:** [README](README.md)

## Entities (logical schema)

| Entity       | Required fields                                                                                                                                          |
|--------------|----------------------------------------------------------------------------------------------------------------------------------------------------------|
| Mountain     | id, number, UTC date, publish timestamp, type, stages, list version refs, version, status, environment seed                                              |
| List         | id/version, title, short title, category/icon, difficulty, scope, accessibility class, source metadata, methodology, units, answers, validation, history |
| Answer       | id, rank 1–10, canonical, aliases, optional value/explanation                                                                                            |
| Player       | anonymous id, optional account/display name, preferences                                                                                                 |
| Attempt      | id, player, mountain/version, mode, route, stage records, total, outcome, status, start/end, eligibility                                                 |
| Stage result | list/version, start/deadline/end, confirmed answer IDs, score, outcome, bank in/out                                                                      |
| Ghost        | id, attempt, stage-relative timestamped count/transition events, outcome                                                                                 |
| Challenge    | opaque id, ghost, mountain/version, created, optional display name, permissions/revocation                                                               |
| Report       | id, mountain/list/version, submitted answer, optional expected/explanation, status/resolution                                                            |
| League       | id, name, owner, members, invitation config, ranking config                                                                                              |
| Correction   | id, affected version, reason, new version, effective time, impact status                                                                                 |

## Constraints

Unique Mountain number/date; standard stages 2/2/1; exactly ten unique
ranks and canonical answer IDs per list; alias collision validation.
Immutable published versions except explicit correction version. One
official attempt per player/Mountain; replay separate. Score derived
from unique confirmed IDs, total sum, stage eligibility and bank cap
validated. Ghost contains counts only, never answer IDs. Aggregate
tables derived from eligible results with denominators and sample sizes.
Store UTC timestamps, relative ghost times, explicit mode and version.

## Lifecycle and privacy

Draft → validated → scheduled → published → archived; correction creates
version. Attempt selected → active → transition → final or abandoned.
Local storage holds active state/history/preferences; backend stores
minimal social records. Raw rejected text only in restricted
reports/logs with defined retention. Future list records private.
Account merge policy and deletion/export workflow require design before
accounts launch.

## Acceptance

Schema validation rejects invalid list length, duplicate ranks, alias
collisions, invalid transitions, impossible bank, duplicate official
attempts and ghost answer leakage. This is a logical model, not final
SQL or API contract.

## Related specifications

See the [documentation index](README.md) for owning documents and
dependencies. Core gameplay owns scoring and timing; accessibility owns
mode exceptions; roadmap owns release scope.
