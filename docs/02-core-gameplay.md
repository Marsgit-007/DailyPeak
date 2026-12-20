# DailyPeak — Core Gameplay

**Version:** 2.2

**Status:** Base Camp and the overall attempt window are confirmed for production. Numerical rules for later stages remain proposals where indicated.

## Daily Mountain
One UTC-day Mountain, two Base Camp genres, two Ridge genres, one shared Summit. Four complete routes. Choose genre before seeing its question; no difficulty or crowd data before choice. No mandatory account. Three different skills: deduction, recall, judgement.

## Base Camp — Impossible
Choose one of two daily categories before seeing the question. After the untimed category choice and countdown, the question becomes available with 20 seconds in Standard or 40 seconds in Accessibility. Tapping an option submits and locks it immediately. The option shown as correct earns 800 m. A plausible wrong answer earns 100 m. Both advance to Ridge after traversal. An impossible answer violates an explicit factual constraint and ends the expedition with no reward. Timeout with no submitted answer ends the expedition with no reward. Reveal all three classifications and explanations. Base Camp produces no Rope. Points and the total score display remain undecided.

## Ridge — Recall
60 seconds. Choose one of two genres. Prompt may be a bounded set (Premier League winners, named human bones under defined scope) or ranked Top 10. Enter as many distinct guesses as possible; submitted guesses appear as neutral chips, not ranked slots. No correctness, matching suggestion, count of valid guesses or environmental validity hint before lock. Allow removal/edit before lock; prevent obvious duplicate strings neutrally. Proposed maximum 10 guesses for consistent scoring; no minimum to submit. At timeout lock saved guesses automatically. Resolve privately at lock by exact normalized matching only: a guess counts only when it exactly matches a canonical answer or an explicitly curated alias after the approved normalization in 07 (case-insensitive, NFC, ordinary/ASCII-whitespace collapse; accents, punctuation, word boundaries and digit sequences preserved; invisible/control input rejected). There is no fuzzy matching, spelling correction or plural inference in the initial release. Resolve duplicates by canonical identity at lock. Reveal in submission order, correct +1, incorrect −1, duplicate 0; net max(0, correct minus wrong). Proposed pass threshold 5 net; 10 net perfect. Each correct lifts the camera; wrong slips slightly, never below stage start. Final elevation derives from net score, not animation order. Early Submit ends guessing irrevocably; if passed, bank min(10, floor(seconds remaining)) as Rope for Summit, otherwise zero. Timeout banks zero. No automatic submission on tenth guess; allow editing until lock.

## Summit — The Final Five
45 seconds plus Ridge Rope (maximum 55). Shared subject and ten statements, exactly five true. Select up to five, deselect freely, lock early with one to five selections; timeout locks current selection including empty. No feedback before lock. Correct +1, incorrect −1, unselected 0. Net max(0, correct minus wrong), maximum 5. Net 3+ Peaked, 5 perfect Summit. Reveal selected statements individually; show remaining truth key and explanations after result. Qualification is evaluated only after all selected statements resolve. No Rope after Summit.

## Scoring and comparison
Proposed total /16 = Base 0–1 + Ridge 0–10 + Summit 0–5. Perfect Peak requires 16 and all stages passed. Minimum Peak 8 (plausible wrong, Ridge 5, Summit 3). Unreached stages labelled not reached, zero contribution. Rank highest stage successfully completed, then total, then Summit net; ties shared. No time tiebreak. Failure cannot be overridden by total. Cross-route rankings casual. Example: correct Base 1, Ridge 8 correct and 1 wrong =7, bank 10s, Summit 4 true and 1 false =3; Peaked 11/16.

## State and timing
Choose Standard or Accessibility before starting the official attempt. A three-second countdown precedes each timed stage. Choices, reveals and traversal are outside each individual challenge timer. Base Camp accepts a submission strictly before its absolute deadline. The existing Ridge and Summit specifications auto-lock their saved answers at the individual deadline.

The confirmed overall attempt window is 15 minutes in Standard or 30 minutes in Accessibility. It starts when the Base Camp question and answer controls become available. Persist its absolute deadline. It continues through later category selection, reveals, traversal and challenges, including while the tab is hidden or closed. Expiry ends an unresolved expedition and retains earned altitude. An already determined terminal outcome stands and its remaining presentation may finish. Further submissions are rejected after expiry. The overall window has no permanent on-screen countdown.

Atomic submissions, immutable results and idempotent visual acknowledgements preserve the attempt on reload. One official attempt per anonymous identity per UTC day, with the original version retained for that attempt. Practice and replay remain separate. No competitive hints.

## Decisions to validate
Formats, delayed Ridge reveal, wrong-answer penalties, early banking and Final Five are agreed. Base Camp’s altitude and timing rules and the overall attempt window are confirmed above. Ridge cap/threshold/penalty, later-stage timers and altitude, Rope caps, overall scoring and rankings still need confirmation or playtesting. Test every outcome, timeout, duplicates, lock races, reload, all routes, minimum and perfect scores, and animation independence.

See [documentation index](README.md). Core Gameplay owns rules.
