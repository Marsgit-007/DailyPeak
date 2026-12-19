# DailyPeak — Core Gameplay

**Document:** `02-core-gameplay.md`  
**Version:** 1.0  
**Status:** Product specification; numerical targets and implementation
choices provisional unless explicitly approved.  
**Index:** [README](README.md)

## Mountain and route

Every UTC day publishes one numbered Mountain with five lists, ten
answers each. Base Camp (easy-medium) offers A/B, Ridge (medium) offers
A/B, Summit (medium-hard) is shared. Four complete routes AA, AB, BA,
BB; prior choice does not alter later options. Titles show category,
scope, period and necessary methodology, not difficulty or crowd stats.
Unchosen options lock for official play. Guess in any order; correct
answers fill actual ranked slots.

## State and timer

Select mode before starting. Choose list, show three-second countdown,
then activate input and 60-second timer on every device. Route selection
and transitions do not consume stage time. No manual pause;
backgrounding does not stop deadline. At zero, reject new confirmations,
resolve score. A confirmation must occur strictly before deadline.
Incorrect and duplicate guesses cost time only. Five correct passes; 0–4
fails; 10 is perfect. At timeout with 5–9, advance automatically or
finish Summit. At ten, end stage automatically. No competitive hints;
original Grappling Hook removed. No auto-submit while typing.

## Rope

At five correct in Base Camp or Ridge, enable Climb with live bank
amount. Continue guessing or end stage. Bank min(10, floor(seconds
remaining)); applies only to next stage, maximum starting timer 70s.
Perfect list automatically banks eligible time. Timeout banks zero.
Summit never banks. Maximum total banked 20s; display actual amount, not
estimated benefit. Example: qualify with 24s, climb at 7s, Ridge starts
at 67s. Climb commits once; simultaneous events resolve by timestamp and
deterministic ordering.

## Score and outcome

One point per unique correct answer, max 30. Pass all stages to Peak
(15–30); Perfect Peak 30. Failure at Base Camp, Ridge or Summit
terminates run. Unreached stages contribute zero but are labelled not
reached. A high total never overrides stage failure. At Summit, keep
guessing until ten or timeout; no early Climb. Compare elevation
successfully completed, total points, then Summit score; ties shared, no
time tiebreaker. Cross-route comparisons are casual, not
difficulty-adjusted.

## Attempts and reset

One official result per persistent anonymous identity per Mountain,
standard or accessibility. UTC midnight reset; started runs retain
original puzzle and version, proposed 30-minute total completion window.
Persist selected list, confirmed answers, deadlines, Rope and state
before transitions. Reload resumes deadline, never grants time. On
return after deadline resolve using saved answers. Proposed rule: at
overall expiry, finalize as abandoned if no natural outcome, no streak
or competitive ranking; never permit restart as official. Practice and
historical challenges separate. Server schedule authoritative.

## Example

Base Camp 6/10, bank 10s; Ridge 5/10 at timeout, bank 0; Summit 7/10;
Peaked 18/30. Share route, score, streak and banked time. Reveal answers
only on explicit action after official result.

## Acceptance

Test all four routes, every failure stage, exact deadline, duplicate,
perfect auto-bank, 0/7/10-second bank, reload, midnight, double click,
and 30/30. No animation changes scoring or timer.

## Related specifications

See the [documentation index](README.md) for owning documents and
dependencies. Core gameplay owns scoring and timing; accessibility owns
mode exceptions; roadmap owns release scope.
