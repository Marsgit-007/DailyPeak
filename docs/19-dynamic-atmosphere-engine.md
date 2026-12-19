# DailyPeak --- Dynamic Atmosphere Engine

**Document:** `19-dynamic-atmosphere-engine.md`\
**Version:** 2.0\
**Status:** User-approved evolving-environment direction; detailed scenarios, timings and implementation choices proposed.\
**Related:** [Visual Identity](03-visual-identity.md), [Living Mountain](04-living-mountain.md), [UI/UX](05-ui-ux-design.md), [Audio](06-audio-design.md), [Architecture](13-technical-architecture.md), [Roadmap](15-development-roadmap.md).

## 1. Vision and ownership

Opening DailyPeak should feel like opening a window into a different little world. Start in a coherent atmospheric landscape and evolve continuously through changes in weather, light, time of day and altitude. A cold morning may become a golden sunset, but not every day follows that sequence. The environment is full-screen and alive even without player input. Document 19 owns natural evolution; document 04 owns reactive gameplay feedback. Neither changes competitive rules.

## 2. Reference library

The nine user-supplied images are artistic references, not licensed production assets. In upload order:

  --------------------------------------------------------------------------------------------------------------------------------------------------------
  Reference filename                                                             Visual qualities to retain
  ------------------------------------------------------------------------------ -------------------------------------------------------------------------
  pink-and-red-flat-minimal-mountain-landscape-background-vector.webp            Rose monochrome silhouettes, oversized white sun, simple angular layers

  2018-02-21-16-58-50.webp                                                       Violet starry sky, pink glow, distant angular formations

  altos-adventure-sunrise-v0-0de2i78grp531.webp                                  Muted dawn, soft haze, tiny forest silhouettes

  cover.webp                                                                     Amber sun, distant balloons and birds, layered horizons

  gsazji1vftp4dvuvlbfq.webp                                                      Cold teal atmosphere, snowy foreground, geometric trees

  IMG_0628.webp                                                                  Deep sunset, foreground silhouettes, atmospheric scale

  istockphoto-2264360655-612x612.webp                                            Teal mountain layers and mist-filled valleys

  mountain-ridge-landscape-illustration-with-orange-gradient-color-vector.webp   Warm gradient sky and dark forest foreground

  mountains simple.webp                                                          Rolling sage and olive hills, pale sky, broad clean shapes
  --------------------------------------------------------------------------------------------------------------------------------------------------------

Create original silhouettes and objects. Retain the approved seven-colour brand palette; environmental colours may extend it. Prefer spacious skies, restrained gradients, soft glow, simple terrain and sparse detail. Avoid literal map graphics, photorealism and visual clutter.

## 3. Independent systems

-   Time: dawn, morning, afternoon, golden hour, sunset, twilight, night.
-   Weather: clear, mist, overcast, rain, snow, distant storm; smooth intensity changes.
-   Terrain: rolling hills, forest, rocky ridges, snowfields, glacial valleys and exposed peaks.
-   Lighting: sky gradient, sun/moon position, glow, shadow tint, atmospheric haze and colour temperature.
-   Life: birds, butterflies, occasional distant animals, vegetation sway.
-   Details: leaves, stars, fireflies, snow, rain and rare events.

The same underlying geometry remains coherent as these systems evolve. No stage-specific background replacement. The sun moves continuously; stars fade in rather than pop in. Weather and time are independent of stage and may change during active guessing.

## 4. Daily environmental journeys

Each published Mountain has a stable seed and versioned curated scenario. All players share the initial world and natural timeline; different play durations and progress produce different views. Archive replays retain the original scenario version. The timeline is a compressed artistic interpretation of time, not local clock or real weather.

  ------------------------------------------------------------------------------------------------
  Scenario                            Example evolution
  ----------------------------------- ------------------------------------------------------------
  Frozen Dawn                         Cold morning → snowfall → golden sunlight

  Last Light                          Golden afternoon → coral sunset → starry night

  Silent Valley                       Dense mist → clearing skies → emerald mountains

  Above the Storm                     Overcast foothills → rain below → clear skies above clouds

  Moonlit Ascent                      Deep night → shooting stars → lavender dawn

  Autumn Passage                      Amber woodland → drifting leaves → violet twilight

  Emerald Horizon                     Sage hills → passing clouds → luminous green valleys

  Rose-Coloured Sky                   Pink dawn → crimson silhouettes → purple dusk
  ------------------------------------------------------------------------------------------------

These are example scenarios, not mandatory daily schedules. Titles may optionally name Mountains. Curate compatible combinations rather than multiplying every preset indiscriminately. Terrain should not abruptly change biome; use elevation bands and gradual transitions. Snow and rain depend on plausible temperature/elevation; stars and aurora require sufficiently dark skies; fireflies belong in suitable lowland conditions. A cold environment can remain cold at sunset.

## 5. Four-layer composition

1.  Seeded world: geometry, biome, starting palette and scenario timeline.
2.  Natural evolution: elapsed active presentation time controls sky, weather, celestial objects and ambient life.
3.  Elevation and progress: camera ascent, vegetation density, horizon, cloud-relative height and climber position.
4.  Gameplay reactions: short impulses for typing, revealed answers, qualification, Rope, urgency and terminal outcomes (document 04).

Compose in that order. Blend bounded reaction offsets over the current natural baseline. Decay back to the evolving baseline, never the initial state. Correctness is not exposed before post-lock reveal. Incorrect guesses cause only a brief disturbance, not sustained bad weather. Terminal outcomes settle gameplay reactions while preserving a beautiful scene. No environmental event changes time allowance, score, answer validity or route difficulty.

## 6. Timeline and interpolation

Use scenario keyframes with time offsets, sky/terrain palette, sun/moon coordinates, weather targets, haze, wind and event eligibility. Interpolate colours and scalar parameters smoothly; crossfade weather emitters and ambience. Keep geometry stable, use eased camera motion and avoid sudden exposure changes. Proposed initial journey duration 2--4 minutes, with hold/slow continuation after the last keyframe; test against real play durations. Do not force a sunset at every stage boundary. Pause decorative elapsed time when hidden; competitive deadlines continue. Resume from saved presentation time and current gameplay state without replaying transient effects. Results preserve the achieved view and may continue gentle ambient motion.

## 7. Parallax and camera

Back to front: sky/celestial objects; distant ranges; middle ranges; near terrain/forest; climber and immediate terrain; foreground silhouettes. Clouds and fog can occupy multiple depths. Near layers move faster than distant layers; sky moves least. Camera ascends smoothly at stage transitions outside competitive time. Correct answers may advance a tiny climber or subtle progress marker without moving the interface. Avoid clipping and empty gaps at different aspect ratios. The climber and literal trail are optional visual accents, not the dominant composition.

## 8. Rare atmospheric moments

Optional shooting stars, aurora, fireflies, sun halos, distant balloons, sea of clouds, rainbows, migrating birds, falling blossoms, distant lightning and lunar eclipses. Use scenario-compatible eligibility, seeded scheduling, cooldowns and bounded frequency; most sessions need not contain a rare event. No collectibles, currency, scoring or rewards. Avoid flashing lightning; offer static equivalents or suppress under reduced motion. Frequencies remain untested.

## 9. UI and sound integration

Full-screen decorative world behind stable readable controls. Use contrast-tested scrims or surfaces, especially over bright snow and night skies. Keep input and timer visible with mobile keyboard open. Ambient sound crossfades with weather, time and altitude; gameplay notes remain independent. Respect mute, autoplay restrictions, reduced motion and static fallback. No required information conveyed only by atmosphere.

## 10. Proposed state contract

World configuration: seed, scenarioId, scenarioVersion, terrain preset, geometry parameters, keyframes, allowed weather/events and asset version. Runtime baseline: presentation elapsed time, time-of-day phase, palette, celestial positions, weather intensities, haze, wind, ambient event state. Progress: stage, elevation, confirmed count and outcome. Reaction state: event IDs, bounded impulses, expiry/decay. Render state: composed values, quality level, viewport and accessibility preferences.

Pure seeded generator and timeline evaluator feed a compositor alongside the gameplay reaction reducer. Visual/audio adapters consume the result. Use deterministic random streams for terrain and event scheduling; rendering quality must not affect gameplay or seeded baseline. Persist scenario identity and elapsed presentation time with attempt state; reconstruct rather than store every particle. Exact types and APIs to be defined during technical design.

## 11. Rendering and performance

Prototype SVG/CSS for silhouettes and Canvas 2D for particles if needed; choose based on profiling. Use elapsed time, requestAnimationFrame, bounded particle pools, capped device pixel ratio and adaptive quality. Avoid expensive full-screen filters on low-power devices. Aim for 60 FPS on capable phones, but responsiveness takes precedence. Stop hidden rendering/audio. Provide static fallback if renderer fails. No full 3D engine required. Test keyboard resize, rotation, desktop, low-power devices, long sessions and rapid events.

## 12. Sandbox --- first interactive milestone

Build a standalone environment-only page using the intended production modules, without trivia backend or accounts. Controls: seed/scenario, time scrubber, play/pause/reset, weather and intensity, elevation, palette, wind, haze, particle density, parallax, quality, reduced motion and mute. Simulate typing, correct, incorrect, duplicate, qualification, Rope, climb, urgency, failure, Summit and Perfect Peak. Include a sample stable UI overlay and keyboard-open viewport simulation. Show current baseline and composed state for debugging. Start with three contrasting journeys (cold-to-warm, sunset-to-night, mist-to-clear); add more after approval. Use original reusable assets, not flattened reference images. Sandbox controls are development tools, not official gameplay controls.

## 13. Acceptance criteria

-   Same seed/version yields same initial terrain and scenario; archive retains it.
-   At least three visually distinct journeys evolve smoothly without scene resets.
-   Weather, light, altitude and gameplay reactions blend independently.
-   Reaction decay returns to current baseline; rapid events do not accumulate unbounded effects.
-   Typing cannot reveal answer correctness; only post-lock reveal events affect progress.
-   Parallax remains coherent at mobile and desktop sizes; no empty layer edges.
-   UI remains legible across all approved atmospheres and keyboard states.
-   Reduced motion, mute and static fallback preserve gameplay.
-   Hidden tab stops decorative work without pausing competitive time.
-   Sandbox demonstrates all essential reactions and passes representative mobile profiling before vertical slice integration.

## 14. Production scope and open decisions

Sandbox first, then overlay mockups and playable vertical slice. Essential natural evolution and reactive feedback are core identity; elaborate rare events and expanded asset libraries can follow later. Theoretical preset combinations are not a content target: compatibility and visual quality matter more. Final art assets, rendering approach, keyframe timings, event frequencies, audio mix and performance budgets remain subject to sandbox testing. No game code or licensed production assets are supplied by this specification.

## V2 gameplay integration (normative)

V2 integration: natural timeline remains independent of gameplay. Only neutral input activity before lock; post-lock reveal impulses for correct/wrong/duplicate, final qualification, Ridge Rope and terminal outcomes. Camera uses continuous grounded main mountain; clouds pass in front and below during finale. No weather-induced difficulty or validity leakage.
