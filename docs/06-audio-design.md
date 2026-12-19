# DailyPeak --- Audio Design

**Document:** `06-audio-design.md`\
**Version:** 2.0\
**Status:** Product specification; numerical targets and implementation choices provisional unless explicitly approved.\
**Index:** [README](README.md)

## Direction

Original restrained ambient soundscape, natural wind and sparse musical textures. Audio is part of the Living Mountain, not arcade effects. Lower elevations may have vegetation and wildlife; higher elevations may have exposed wind. Time of day and weather independently shape the ambience. No copied music from reference games.

## Event mapping

  ---------------------------------------------------------------------------
  Event           Sound
  --------------- -----------------------------------------------------------
  Idle            Gentle wind, occasional distant nature

  Typing          Optional soft wood/stone taps, independent of correctness

  Correct         Delicate note, consecutive notes harmonise

  Incorrect       Muted gentle response, no harsh buzzer

  Duplicate       Quiet neutral cue

  Qualification   Uplifting chord

  Rope            Soft string tension/release

  Climb           Crossfade to higher-altitude ambience

  Final seconds   Restrained pulse

  Summit          Musical resolution

  Perfect Peak    Distinct richer resolution

  Failure         Gentle unfinished phrase
  ---------------------------------------------------------------------------

## Behaviour

Separate music, ambience, interaction effects and haptics controls. Respect mute, user gesture autoplay restrictions and saved settings. No sound necessary to play; visual/text equivalents for all important cues. Avoid overlapping notes becoming loud; cap voices and rate-limit repeated effects. Stop or suspend audio when hidden; timer continues. Audio never delays input or changes score. Proposed Web Audio API with lightweight assets and crossfades; validate device support.

## Acceptance

Mute works immediately, rapid answers remain pleasant, incorrect reveals use gentle cues while applying gameplay penalties, no audio leaks match status before post-lock reveal, background/resume does not restart competitive time. Actual composition, volume levels and asset licensing remain open.

## Related specifications

See the [documentation index](README.md) for owning documents and dependencies. Core gameplay owns scoring and timing; accessibility owns mode exceptions; roadmap owns release scope.

## Natural atmosphere integration (v1.1)

The atmosphere engine supplies weather intensity, wind, elevation and time-of-day parameters. Crossfade compatible ambience beds (wind, rain, quiet snow, forest birds, night insects where appropriate); do not restart tracks on every stage. Smooth gain changes and keep a bounded mix. Gameplay notes and Rope cues sit above this baseline and decay independently. Rare events may have subtle optional sound, never a required cue. No audio correctness hints before post-lock reveal. Suspend when hidden and reconstruct current mix on return; respect mute and autoplay. Test overlapping weather transitions and rapid answers for clipping and fatigue. Actual compositions and mix levels remain provisional. See [19](19-dynamic-atmosphere-engine.md).

## V2 gameplay integration (normative)

V2: neutral selection and chip sounds; no validity-dependent audio until lock. Reveal correct/wrong/duplicate cues, final qualification chord only after net resolution, impossible failure gentle, Ridge-only Rope, final Summit resolution. Skip coalesces cues; no score effects.
