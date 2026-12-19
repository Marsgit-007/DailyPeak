# DailyPeak — Social and Ghost Racing

**Document:** `09-social-and-ghost-racing.md`  
**Version:** 1.0  
**Status:** Product specification; numerical targets and implementation
choices provisional unless explicitly approved.  
**Index:** [README](README.md)

## Crowd statistics

Eligible completed standard runs only; exclude practice, accessibility,
replay and invalid submissions. List: attempts, selection %,
mean/median, pass and perfect rate; denominator selection among players
selecting at that stage. Stage pass rate among attempted stage; overall
Peak among completed runs. Mountain: completed runs, average score,
perfect rate, route popularity, banked time. Complete route requires
both branch selections; route stats label population. Editorial vs
observed difficulty separate; self-selection prevents universal
difficulty claims. Proposed thresholds: 30 list attempts basic stats,
100 Trap/Gift, 200 completed runs percentile. Show sample size and
insufficient-data state.

## Trap/Gift and rankings

Trap underperforms editorial expectation; Gift exceeds it. Use expected
ranges, average/pass rate, historical comparisons and sample size, not
merely relative list rank. Neither required daily. Compare highest stage
completed, total, Summit score; ties shared. Percentile snapshot at
share time; same-route and Summit comparisons preferred. Proposed
percentile = proportion strictly below player, ties treated
consistently. Casual rankings, not verified high-stakes competition.

## Challenge and ghost

Share opaque challenge link identifying puzzle/version, route, progress
timeline, outcomes, Rope and optional display name; no answers/private
info. Recipient chooses Race Their Route or Choose Your Own Route
(post-run comparison). Current unplayed Mountain may count as official;
already played or historical is replay/archive. Ghost timeline records
relative stage start, correct-count increments, qualification, Climb,
bank, completion/failure; no answer text, rank positions, keystrokes or
rejected guesses. Stage-relative synchronisation; challenger makes
independent Rope decisions. Ghost final score stays visible after it
finishes; challenger can advance without waiting. If original failed
early, later stage has no ghost. Optional hide. Compare final outcomes
using standard ordering; draw possible.

## Private leagues (later)

Invite link/code, private by default, optional persistent identity,
member names, daily routes/results, weekly standings, streaks, perfects
and challenge records. Weekly order Peaks, total points, Summit points;
missed days zero, ties shared. Everest separate or normalised before
inclusion. Owners manage invites/members; leave supported. No answer
spoilers before own run.

## Acceptance

Test same/different route, expired link, invalid ghost events, early
failure, different Rope, ties, insufficient sample, duplicate
submissions and privacy. No ghost reveals answer identities. Social
outage does not block core play.

## Related specifications

See the [documentation index](README.md) for owning documents and
dependencies. Core gameplay owns scoring and timing; accessibility owns
mode exceptions; roadmap owns release scope.
