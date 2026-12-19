# DailyPeak --- UI/UX Design

**Document:** `05-ui-ux-design.md`\
**Version:** 1.1\
**Status:** Product specification; numerical targets and implementation choices provisional unless explicitly approved.\
**Index:** [README](README.md)

## Screen flow

Home shows logo, Mountain number/date, two Base Camp choices, unobtrusive rules/settings/stats/archive. Returning players resume or see results. First-time explanation dismissible. Route cards show full title, category/icon, scope and date; no answers or live stats. Selection locks only when attempt starts; countdown prepares input. Ridge repeats choice; Summit is forced. Transition camera ascends without using stage time.

## Gameplay layout

Stable top region: stage, question, prominent tabular countdown, score and progress. Ten numbered slots in readable one- or two-column layout; correct answer fills rank, long names wrap without hiding controls. Input, suggestion/confirmation and Climb remain visible with mobile keyboard. Ghost optional, compact and hideable. Climb shows actual bank and qualification text. Timer urgency above 20 normal, 10--20 emphasis, final 10 urgent, optional final five cues. No blocking animation. Keyboard Enter confirms; touch control has accessible label. Clear accepted input, retain focus where supported; incorrect input editable; duplicate feedback brief.

## Results and navigation

Outcome, total, stage scores, route, elevation, banked time, remaining time, streak, achievements and personal records. Primary Share and Challenge; secondary View Answers, Explore Other Routes, Statistics. Reveal played answers with ranks, found markers, values, aliases, sources and methodology. Unplayed lists offer Try or Reveal separately; no accidental spoilers. Crowd stats after sufficient sample. Archive browse by date/number/status/category. Settings include theme, sound, motion, accessibility mode and privacy.

## States and edge cases

Loading, offline, stale puzzle, invalid challenge, completed attempt, expired deadline, missing stats, failed sync and correction notice need clear recoverable states. No compulsory login. Mobile keyboard resize must not obscure timer or input; avoid forced scroll and unexpected keyboard dismissal. Desktop responsive rather than separate rules. No pre-answer correctness environmental cues.

## Acceptance

Test small phones, keyboard open, long question/answer, screen reader, landscape, desktop keyboard, rapid submission, reduced motion and offline recovery. Core actions reachable without unnecessary menus. Final wireframes and dimensions not yet approved.

## Related specifications

See the [documentation index](README.md) for owning documents and dependencies. Core gameplay owns scoring and timing; accessibility owns mode exceptions; roadmap owns release scope.

## Full-screen environmental presentation (v1.1)

Use a continuous edge-to-edge landscape behind a stable foreground UI rather than a separate illustration header. Use restrained parchment or dark scrims/panels as needed; avoid excessive transparency where it compromises contrast. Keep timer, question, ranked slots, input and Climb legible during all sky, weather and lighting transitions. Reserve visible sky and foreground margins where practical, but gameplay takes priority on small screens and with the keyboard open. Use responsive safe areas and viewport resizing; never require scrolling to confirm an answer. Background is decorative, pointer-transparent and excluded from the accessibility tree. Reduced-motion/static mode retains the same controls. Test the overlay against dawn, night, bright snow, mist, rain and high-contrast sunset. Final mockups remain pending. See [19](19-dynamic-atmosphere-engine.md).
