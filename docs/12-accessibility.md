# DailyPeak — Accessibility

**Document:** `12-accessibility.md`  
**Version:** 2.0  
**Status:** Product specification; numerical targets and implementation
choices provisional unless explicitly approved.  
**Index:** [README](README.md)

## Requirements

Target WCAG 2.2 AA where applicable; actual audit required. Clear
contrast, scalable text, visible focus, colour-independent status,
semantic controls, screen reader labels for slots, timer and
suggestions, keyboard-only navigation, large touch targets and
alternative input support. Avoid announcing every timer tick; announce
meaningful thresholds and qualification. No important audio-only
information. Light/dark mode. Respect reduced-motion preference and
provide explicit setting.

## Modes

Select standard 60s, extended or untimed before official start. Proposed
extended timer 120s per stage; validate with users. Accessibility
results labelled and excluded from standard rankings, but count
participation streak. Untimed mode has no time bank; Climb remains
available after five. Proposed extended mode retains ten-second Rope
cap. Practice settings separate. Cannot switch mid-run and retain
standard eligibility.

## Living Mountain and input

Reduced motion removes parallax, camera travel, particles and rhythmic
effects; use static composition and gentle state changes. No flashing,
shaking or obscuring controls. Audio/haptics optional. Mobile keyboard
must not hide input or timer. Support IME, screen reader and physical
keyboard. Performance degradation reduces decorative effects only, never
time or score.

## Acceptance

Test VoiceOver/TalkBack and desktop screen reader, keyboard, zoom,
contrast, reduced motion, mute, small viewport, extended/untimed, and
mode separation. Accessibility target is not a claim of compliance.

## Related specifications

See the [documentation index](README.md) for owning documents and
dependencies. Core gameplay owns scoring and timing; accessibility owns
mode exceptions; roadmap owns release scope.

## V2 gameplay integration (normative)

V2: accessible radio-like Base options, editable Ridge chips with named remove buttons, Summit toggle buttons with selected count and max five, explicit lock. Announce reveal results and final net without flooding live regions. Reduced motion replaces camera slips with text; skip reveal, extended/untimed modes separate competitive ranking but count participation. No correctness cues before lock.
