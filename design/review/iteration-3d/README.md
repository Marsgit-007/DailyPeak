# Task 003D creative review

The same Alpine Peak seed, `ridge-4192`, is visible in all eight stage captures. The route runs from the sheltered western foothill across the exposed eastern ledge and back up the central ribs to the summit.

[Open the desktop and portrait contact sheet](alpine-contact-sheet.png)

| Alpine Peak camera | Desktop · 1440 × 900 | Portrait mobile · 390 × 844 |
| --- | --- | --- |
| Base Camp | [Preview](desktop-base.png) | [Preview](mobile-base.png) |
| Ridge | [Preview](desktop-ridge.png) | [Preview](mobile-ridge.png) |
| Summit | [Preview](desktop-summit.png) | [Preview](mobile-summit.png) |
| Full Mountain | [Preview](desktop-full.png) | [Preview](mobile-full.png) |

[Emerald Giant full view](desktop-emerald-full.png) · [Twin Peaks full view](desktop-twin-full.png)

[Alpine Peak route, zones and bounds](desktop-route-guides.png)

[Golden light](desktop-golden-full.png) · [Rain at the Ridge](desktop-rain-ridge.png) · [Near-camera fog](desktop-near-camera-fog.png) · [Moonlit Summit](mobile-moonlight-summit.png) · [Snowfall at Summit](mobile-snow-summit.png)

## Implementation and checks

The renderer uses seeded strata for a continuous silhouette, four connected buttresses and a sparse group of motifs at each elevation. Its world-space model records the three anchors, the entire route, a summit and secondary scenic targets. The camera scales those coordinates uniformly in physical pixels and composes the portrait and desktop views separately. Geometry is cached across weather, lighting, viewport and camera changes.

The existing atmosphere places distant weather behind the mountain and selected clouds and wildlife in front. The foreground fog, front precipitation and near-camera fog retain their depth order. Local pines and grass share the existing wind and reduced-motion state. Main Mountain controls sit at the top of the collapsible inspector, with temporary development guides and the existing clean preview.

The geometry check exercised 120 seeded configurations across the three archetypes. It verified reproducibility, variation across seeds, continuous route containment, the highest point and intended camera framing at three viewport sizes. The browser check exercised day and night material changes, seed regeneration and restoration, control isolation, responsive framing, preview, guides, reduced motion, synthetic tab suspension and running rain, front clouds, fog and wildlife. Both checks ran on desktop hardware. The mobile view is browser emulation.

[Architecture and specification discrepancies](../../../docs/20-main-mountain-and-cinematic-camera.md) · [Browser checks and captures](verify.cjs) · [Seeded geometry checks](world-check.cjs)

## Performance comparison

The production comparison reused the 003C Chromium harness and its seeds, viewports, quality levels, CPU throttle, inspector modes and sample lengths. A same-machine rerun of the approved renderer gave a second reference before editing the renderer. The full matrix covers nine scenarios in each inspector mode, with separate delivery-build repeats for combined stress, the full journey and continuous lighting. [Measurements](measurements.md) · [003C production benchmark](../iteration-3c/measurements.md) · [003D trace summaries](profiling)

The first desktop combined preview dropped to 43.2 callbacks per second. In the same build family, hiding the new mountain restored 60.0 callbacks per second and freezing its materials reached 46.3. That pointed to the mountain’s paint and compositing work in the scene. A separate Canvas renderer and an experiment sharing the middle precipitation canvas both made mobile stress results worse than the initial direct SVG renderer. With the shared plane, hiding front clouds improved mobile preview from 35.7 to 49.7 callbacks per second in the short combined test. The delivered renderer keeps a single crossing cloud in front and sends the rest through the original depth layers. It culls offscreen snow and vegetation, avoids filling the whole outline behind already opaque faces, and isolates the SVG paint layer only on wide viewports. [Initial mobile run](profiling/003d-mountain-mobile.json) · [Mountain hidden](profiling/003d-hidden-desktop.json) · [Materials frozen](profiling/003d-material-frozen-desktop.json) · [Shared Canvas](profiling/003d-shared-mobile.json) · [Front-cloud comparison](profiling/003d-no-front-clouds-mobile.json)

The full-matrix clear, rain, snow, fog and wildlife cases stayed near 60 browser callbacks per second on both test profiles, with approximately 30 artwork frames per second on emulated mobile. Clean Frozen Dawn held a 16.8 ms p95 on desktop and 17.1 ms on emulated mobile, matching 003C. In the release spot check, clean continuous lighting matched the 003C p95 on both profiles, and the combined preview matched the desktop baseline p95. Two combined-stress results still missed the baseline. Desktop p95 with the inspector open rose from 16.8 to 33.3 ms, and emulated mobile p95 in clean preview rose from 17.3 to 33.3 ms. The emulated mobile inspector held its 33.4 ms p95 in the combined release check. Its full-matrix journey delivered fewer callbacks than the baseline. [Desktop release data](profiling/release-desktop.json) · [Mobile release data](profiling/release-mobile.json)

To rerun on a local production server, install Playwright or point `DAILYPEAK_PLAYWRIGHT` at an available Playwright module. Set `DAILYPEAK_PROFILE_DIR` to a directory for the new measurements. Chrome may be overridden with `DAILYPEAK_CHROME`.

```powershell
npm run typecheck
npm run build
npm run start
```

```powershell
node design/review/iteration-3d/world-check.cjs
node design/review/iteration-3d/verify.cjs 3000
node design/review/iteration-3c/profile.cjs profile mountain-production 3000 both
```

## Scope of the model

The route is a world-space polyline with authored anchors and a visible trail at select ledges. Traversal and collision belong to future development. Clouds, wildlife and fog use depth-plane occlusion. Snow cover is a seeded surface treatment and editor setting, independent of active snowfall. The full view places the lower apron behind a foreground valley bank. The safe-area marking is a framing aid for future UI work.
