# Above the Clouds

In Atmosphere Lab, open **Summit Reveal** and choose **Preview successful reveal** to start at Summit. **Preview complete ascent and reveal** starts at Base Camp. The play controls, timeline, phase timing, duration, and skip all use the existing cinematic camera controller. Hide the controls to see the uninterrupted scene.

The reveal uses Monumental Minimalism with softened relief. It inherits the scene’s current weather and time. **Environmental reveal presets** explicitly applies a test configuration when selected. The flag, completed route and results placement each have their own switch.

## Creative review

| Preview | Recording |
| --- | --- |
| Golden Triumph · complete ascent from Base Camp | [Desktop](reveal-desktop-golden.mp4) |
| Emerald Serenity · daylight and complete ascent | [Portrait](reveal-portrait-emerald.mp4) |
| Midnight Summit | [Portrait](reveal-portrait-midnight.mp4) |
| Above the Storm · cloud traversal | [Desktop](reveal-desktop-storm.mp4) · [Portrait](reveal-portrait-storm.mp4) · [Cloud passage still](cloud-passage-portrait.png) |
| Frozen Horizon · snowfall | [Portrait](reveal-portrait-frozen.mp4) |
| Lavender Victory · flag and completed route | [Portrait](reveal-portrait-lavender.mp4) · [Route still](completed-route-portrait.png) |
| Reduced-motion cut | [Portrait](reveal-portrait-reduced.mp4) |

[Desktop final compositions](reveal-contact-desktop.png) · [Portrait final compositions](reveal-contact-portrait.png)

[Desktop results safe area](results-safe-area-desktop.png) · [Portrait results safe area](results-safe-area-portrait.png)

## Implementation

The camera keeps the Summit gameplay projection through recognition, lifts above the peak and moves the focal point across the saddle. The camera then pulls back at uniform scale, looks down toward the foothills and settles into the framing for the current viewport. The two ascent legs and the final reveal share one clock and operate on the same seeded world.

Mountain-relative elevations position lower fog bands. The existing near-camera fog buffer renders the crossing, and the existing cloud planes move beneath the viewpoint during emergence. The resulting high-altitude sky and precipitation are presentation adjustments. Weather, wind, lighting time and seeded drift continue to evolve. The optional route follows the original climb points, and the flag is anchored to the highest summit and painted with the current light.

The results placement uses neutral placeholders. Its disabled buttons demonstrate spacing for future actions. Reduced motion uses a stable cut and skips the recognition pulse. A keyboard-focusable skip action remains available in the cinematic.

## Verification and reproduction

Run `npm run typecheck`, `npm run build`, and `npm run start` from the repository root. The world test exercises 240 seeded configurations of all archetypes and Alpine treatments, assessing route containment, reveal continuity and default framing. The browser runner checks all three archetypes, preserved geometry and weather, evolving light, pause and resume, orientation, the timeline, skip, reduced motion and the independent landmarks. [World checks](../iteration-3d/world-check.cjs) · [Review runner](review.cjs)

Run `node design/review/iteration-3f/review.cjs verify 3000` against the production server. The runner also accepts `record`, `compositions`, and `profile` as its first argument, plus `DAILYPEAK_PLAYWRIGHT` and `DAILYPEAK_CHROME` environment overrides. Recording uses FFmpeg.

## Performance

The test runs on desktop Chromium at 1440 × 900, DPR 1 and High quality, then at a 390 × 844 portrait viewport, DPR 3 and Balanced quality with 4× CPU throttling. The ordinary case uses partly cloudy weather and evolving daylight. The combined case adds overlapping rain and snow, wind, valley fog, near-camera fog and high cloud coverage.

The profile records a stationary Summit sample, the complete ascent and reveal, and a stationary final sample. Cloud passage and grand reveal are also recorded separately within the moving sequence. Browser callback rate, camera transform changes and renderer-reported atmospheric paints are measured independently. The MP4 encoding rates are fixed for playback.

The original Task 003E harness provides a matched ascent-only check with the same starting light and weather conditions as its published baseline. Reveal-only landmark and foothill artwork stays out of rendering during the ascent. [Reveal profile](performance.json) · [Ascent regression check](ascent-regression.json) · [Task 003E baseline](../iteration-3e/performance.json)

Each cell shows browser callbacks/s, camera updates/s, median atmosphere paints/s, then p95 callback interval in milliseconds.

| Phase | Desktop ordinary | Desktop combined | Portrait ordinary | Portrait combined |
| --- | ---: | ---: | ---: | ---: |
| Summit gameplay | 53.0 / 0 / 57 / 33.3 | 43.8 / 0 / 43 / 33.4 | 24.4 / 0 / 25 / 50.2 | 20.1 / 0 / 21 / 66.7 |
| Cloud passage | 60.0 / 60.0 / 60 / 16.9 | 54.8 / 54.8 / 58 / 33.3 | 19.7 / 19.7 / 20 / 50.1 | 20.3 / 20.3 / 21 / 50.5 |
| Grand reveal | 58.5 / 58.5 / 60 / 16.8 | 47.6 / 47.6 / 52 / 33.4 | 22.6 / 22.6 / 23 / 50.2 | 16.9 / 16.9 / 19 / 83.4 |
| Final composition | 60.0 / 0 / 60 / 16.8 | 51.3 / 0 / 53 / 33.4 | 21.9 / 0 / 24 / 66.6 | 18.0 / 0 / 18 / 66.7 |
| Complete ascent and reveal | 57.5 / 55.2 / 60 / 16.9 | 52.0 / 49.9 / 56 / 33.4 | 21.9 / 21.1 / 23 / 50.4 | 19.0 / 18.1 / 20 / 66.7 |

The eleven-second sequence maintained elapsed-time pacing in all samples. Combined portrait weather produced the slowest grand reveal interval. The stationary final scene continued painting the atmosphere after the camera settled.

| Matched ascent-only profile | Task 003E camera updates/s · p95 | Task 003F camera updates/s · p95 |
| --- | ---: | ---: |
| Desktop · ordinary | 58.4 · 17.1 ms | 56.0 · 17.1 ms |
| Desktop · combined | 52.6 · 33.4 ms | 43.7 · 33.4 ms |
| Portrait · ordinary | 33.9 · 49.7 ms | 21.8 · 66.1 ms |
| Portrait · combined | 25.2 · 50.1 ms | 18.0 · 83.2 ms |

Desktop p95 matched the published ascent checks. The portrait rerun had lower throughput before the reveal began, and combined-weather p95 was approximately 83 ms in both the ascent-only control and the grand reveal. These spot checks were collected in separate runs. They do not isolate a cost attributable to the reveal.

## Known limitations

Cloud banks are layered 2D effects positioned relative to the mountain. The final zoom and elevation sliders can intentionally crop the outer terrain during development. On emulated portrait, raster load and heavy atmospheric effects limit frame pacing. No physical mobile device was profiled.
