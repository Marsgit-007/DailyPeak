# DailyPeak — Testing and Balancing

**Document:** `16-testing-and-balancing.md`  
**Version:** 1.0  
**Status:** Product specification; numerical targets and implementation
choices provisional unless explicitly approved.  
**Index:** [README](README.md)

## Playtest design

Recruit 30–50 varied casual/expert, mobile/desktop, international and
accessibility users. Seven consecutive Mountains. Observe behaviour and
interview after runs; do not rely on compliments. Compare 45/50/60s,
Rope caps, confirmation UI, difficulty, route vs fixed, share formats
and ghost vs ordinary comparison. Separate experimental rulesets in
rankings.

## Provisional targets

| Metric                        | Initial target |
|-------------------------------|----------------|
| Started runs reaching outcome | 85%+           |
| Base Camp pass                | 80–90%         |
| Ridge pass among attempts     | 65–80%         |
| Summit pass among attempts    | 45–65%         |
| Overall Peak                  | roughly 25–45% |
| Next-day retention            | 40%+           |
| Seven-day retention           | 20%+           |
| Share initiation              | 15%+           |
| Median session                | 2–4 min        |

These are hypotheses, not benchmarks; conditional stage targets imply
roughly 23–47% overall if all qualifiers continue.

## Test matrix

Gameplay: all routes, all failures, 5/10 and 10/10, Rope 0/7/10,
deadline, double submit, reload, background, midnight. Matching:
aliases, typos, collisions, duplicate, unrelated input, IME, no prefix
leak. UI: small phones, keyboard, long text, accessibility, reduced
motion. Environment: typing independent of correctness, no blocking,
hidden tab, low power, transitions. Content: source, ties, dates,
aliases, publication and backup. Social: ghost timing, no spoilers,
invalid link, sample threshold, ties, replay exclusions.
Privacy/security: future content, admin access, rate limits, raw input
handling.

## Metrics and decisions

Track abandonment, stage pass, score, active time, Rope, route
distribution, input rejection, correction rate, content production time,
return after failure/success, sharing and challenge conversion.
Investigate mobile typing frustration and selection bias. Iterate only
on evidence; avoid treating small beta as proof of market fit.

## Acceptance

No critical gameplay or accessibility blocker before launch; document
known defects, test evidence and decisions. Exact performance thresholds
beyond proposed targets remain open.

## Related specifications

See the [documentation index](README.md) for owning documents and
dependencies. Core gameplay owns scoring and timing; accessibility owns
mode exceptions; roadmap owns release scope.
