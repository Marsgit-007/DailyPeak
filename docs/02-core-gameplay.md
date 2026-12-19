# DailyPeak — Core Gameplay

**Version:** 2.0  
**Status:** Gameplay formats approved; numerical balance and unresolved rule defaults proposed.

## Daily Mountain
One UTC-day Mountain, two Base Camp genres, two Ridge genres, one shared Summit. Four complete routes. Choose genre before seeing its question; no difficulty or crowd data before choice. No mandatory account. Three different skills: deduction, recall, judgement.

## Base Camp — Impossible
15 seconds, three options: one correct, one plausible wrong, one impossible (violates an explicit factual constraint, not merely less likely). Select and lock one; no feedback before lock. Correct advances; impossible ends run immediately after reveal. Proposed default for plausible wrong: advance with zero points, while correct earns 1. Timeout ends run; no selection is not a plausible wrong. Reveal all three with explanations. No Rope earned here (proposed). 

## Ridge — Recall
60 seconds. Choose one of two genres. Prompt may be a bounded set (Premier League winners, named human bones under defined scope) or ranked Top 10. Enter as many distinct guesses as possible; submitted guesses appear as neutral chips, not ranked slots. No correctness, matching suggestion, count of valid guesses or environmental validity hint before lock. Allow removal/edit before lock; prevent obvious duplicate strings neutrally. Proposed maximum 10 guesses for consistent scoring; no minimum to submit. At timeout lock saved guesses automatically. Resolve aliases and duplicates privately at lock. Reveal in submission order, correct +1, incorrect −1, duplicate 0; net max(0, correct minus wrong). Proposed pass threshold 5 net; 10 net perfect. Each correct lifts the camera; wrong slips slightly, never below stage start. Final elevation derives from net score, not animation order. Early Submit ends guessing irrevocably; if passed, bank min(10, floor(seconds remaining)) as Rope for Summit, otherwise zero. Timeout banks zero. No automatic submission on tenth guess; allow editing until lock. 

## Summit — The Final Five
45 seconds plus Ridge Rope (maximum 55). Shared subject and ten statements, exactly five true. Select up to five, deselect freely, lock early with one to five selections; timeout locks current selection including empty. No feedback before lock. Correct +1, incorrect −1, unselected 0. Net max(0, correct minus wrong), maximum 5. Net 3+ Peaked, 5 perfect Summit. Reveal selected statements individually; show remaining truth key and explanations after result. Qualification is evaluated only after all selected statements resolve. No Rope after Summit.

## Scoring and comparison
Proposed total /16 = Base 0–1 + Ridge 0–10 + Summit 0–5. Perfect Peak requires 16 and all stages passed. Minimum Peak 8 (plausible wrong, Ridge 5, Summit 3). Unreached stages labelled not reached, zero contribution. Rank highest stage successfully completed, then total, then Summit net; ties shared. No time tiebreak. Failure cannot be overridden by total. Cross-route rankings casual. Example: correct Base 1, Ridge 8 correct and 1 wrong =7, bank 10s, Summit 4 true and 1 false =3; Peaked 11/16.

## State and timing
Choose mode before start. Three-second countdown before each timed stage; transitions, reveal and choices outside timer. Absolute deadline; lock strictly before deadline or auto-lock saved state at expiry. No pause on hidden tab. Atomic lock, immutable result, idempotent reveal events. Reload resumes saved deadline or resolved reveal; never replay scoring. One official attempt per anonymous identity per day, standard or accessibility; UTC reset, original version retained for started run, proposed 30-minute completion window. Abandoned at overall expiry if no natural outcome; no restart or streak. Practice/replay separate. No competitive hints.

## Decisions to validate
Formats, impossible elimination, delayed Ridge reveal, wrong-answer penalties, early banking and Final Five are agreed. Base plausible-wrong advancement, Base scoring, Ridge cap/threshold/penalty, total /16, timers, Rope cap and ranking are proposed implementation defaults; playtest and obtain approval before freezing. Test every outcome, timeout, duplicates, lock races, reload, all routes, minimum and perfect scores, and animation independence.

See [documentation index](README.md). Core Gameplay owns rules.
