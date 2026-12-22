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

There is one universal official timing mode (decision D02): every player
receives identical stage timers, overall attempt window, scoring,
qualification thresholds, Rope and maximum altitude. There is no
extended-timer or untimed official mode and no player-facing timing-mode
selection. This does not remove general accessibility features (below):
reduced motion, keyboard navigation, screen reader semantics, focus
management, readable and scalable typography, responsive layouts and
touch targets are preserved for everyone. Legacy saved runs that record
an old mode identifier remain safe to restore and are never silently
reinterpreted under shorter deadlines; production rules map every legacy
identifier to the same universal values.

## Living Mountain and input

Reduced motion removes parallax, camera travel, particles and rhythmic
effects; use static composition and gentle state changes. No flashing,
shaking or obscuring controls. Audio/haptics optional. Mobile keyboard
must not hide input or timer. Support IME, screen reader and physical
keyboard. Performance degradation reduces decorative effects only, never
time or score.

## Acceptance

Test VoiceOver/TalkBack and desktop screen reader, keyboard, zoom,
contrast, reduced motion, mute and small viewport, plus identical
universal timers for every legacy mode identifier. Accessibility target
is not a claim of compliance.

## Related specifications

See the [documentation index](README.md) for owning documents and
dependencies. Core gameplay owns scoring and timing (one universal
mode); accessibility owns the preserved access features; roadmap owns
release scope.

## V2 gameplay integration (normative)

V2: accessible radio-like Base options, editable Ridge chips with named remove buttons, Summit toggle buttons with selected count and max five, explicit lock. Announce reveal results and final net without flooding live regions. Reduced motion replaces camera slips with text; skip reveal. Official timing is universal (production-1), with legacy mode identifiers retained only inside saved-run compatibility. No correctness cues before lock.
