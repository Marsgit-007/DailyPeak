# Task 003E cinematic ascent

Open **Cinematic Camera** in Atmosphere Lab. **Preview complete ascent** starts at Base Camp, passes Ridge and settles at Summit. The individual ascent buttons move from the current camera position. **Hide controls** leaves the cinematic playing. The default is 2.5 seconds per leg at 1× with smooth easing. Quick, Standard and Extended use 0.8, 1.5 and 5 seconds per leg.

- [Desktop complete ascent](ascent-desktop-complete.mp4) and [portrait complete ascent](ascent-portrait-complete.mp4)
- [Portrait cloud traversal](ascent-portrait-cloud.mp4) and [cloud bank still](cloud-traversal-portrait.png)
- [Portrait reduced-motion demonstration](ascent-portrait-reduced.mp4)
- [Camera path and elevation diagnostics](camera-diagnostics.png)

## Camera and atmosphere

Monumental Minimalism is the starting Alpine treatment. The surface relief is closer to Soft Atmospheric, and the other three treatments remain selectable. The cinematic path uses the same campsite, Ridge lookout, summit, and intervening route points as the seeded world. Main Mountain retains a separate static Full Mountain development preset.

The controller advances independently of the lighting and weather clocks. Its two legs use elapsed visible time, a scenic horizontal curve and strictly increasing elevation. Each shot inherits the desktop or portrait framing of its surrounding landmarks. A small zoom opening mid-leg helps expose the valley. The camera interpolates to the new target when redirected. Pause holds the current position, the timeline and elevation controls seek the same path, and restarting parks at Base Camp.

The stage geometry and mountain proportions persist on rotation. The foreground moves more than the distant ranges, then drops away and fades above Ridge. The stars, sun and moon keep their own presentation. A mountain-relative cloud bank passes through the existing lit fog lobes, with weather-driven intensity or a curated bank for review. The operating-system motion preference and the camera preview switch use immediate stable stage changes.

## Verification

Run `npm run typecheck`, `npm run build`, and `npm run start` from the repository root. The geometry check exercises all three archetypes and the Alpine variations over 240 seeded configurations. The review runner exercises both legs, retargeting, pause, resumption, scrubbing, orientation, tab suspension, reduced motion, lighting continuity, and a hidden-control cloud crossing. [World check](../iteration-3d/world-check.cjs) · [Browser review runner](review.cjs)

To rerun the browser review against port 3000, use `node design/review/iteration-3e/review.cjs verify 3000`. Replace `verify` with `record`, `profile`, or `profile-held` to regenerate the MP4s, full-ascent performance, or stationary Ridge comparison. The runner accepts `DAILYPEAK_PLAYWRIGHT` and `DAILYPEAK_CHROME` overrides. Recording also uses FFmpeg.

## Performance

The production spot checks use a five-second ascent through both legs and a five-second stationary Ridge comparison. Desktop Chromium uses High quality at 1440 × 900 and DPR 1. Portrait uses Balanced quality at 390 × 844 and DPR 3 with 4× CPU throttling on the same desktop. The ordinary case uses partly cloudy weather and evolving daylight. The combined case adds rain, snow, wind, cloud coverage, valley fog and near-camera fog.

Camera transform updates, actual atmosphere paint cadence and browser callback intervals are measured separately. The stationary shot provides context for existing scene cost, while the ascent changes how much of the mountain is inside the viewport. [Full-ascent samples](performance.json) · [Stationary Ridge samples](performance-held.json)

| Full-ascent profile | Browser callbacks/s | Callback p95 | Camera updates/s | Median atmosphere paints/s |
| --- | ---: | ---: | ---: | ---: |
| Desktop · ordinary | 58.2 | 17.1 ms | 58.4 | 60 |
| Desktop · combined | 52.4 | 33.4 ms | 52.6 | 60 |
| Portrait · ordinary | 33.7 | 49.7 ms | 33.9 | 31 |
| Portrait · combined | 25.0 | 50.1 ms | 25.2 | 26 |

The stationary Ridge control had a desktop p95 of 17.1 ms in ordinary weather and 33.4 ms in combined weather. On emulated portrait the ascent increased ordinary-weather p95 from 33.5 to 49.7 ms. Both portrait combined-weather samples reached 50.1 ms p95.

The complete path took approximately five seconds in each sample. At lower frame rates the renderer draws fewer intermediate camera positions over the same transition duration.

## Known limitations

The world is layered 2D artwork. The scenic path follows landmarks without collision or a player character, and resize recomposes the same world for the viewport. Reduced motion cuts directly between stable viewpoints. Full-ascent playback stops at the Summit gameplay camera. The successful reveal and gameplay timer integration are outside this task. Portrait cadence is measured in emulation and varies with combined effects and raster load.
