# Mountain grounding and environmental integration

Task 003F painted the lower mountain and its meadow inside a rounded heel. A separate reveal ridge moved in screen space and left both ends of that heel visible. Clear-weather captures show the exposed edge particularly well on desktop. [Root-cause analysis](root-cause.md)

The corrected scene extends both mountain toes into seeded foothills and an opaque valley floor. The original summit, ledges, campsite and route still occupy their original world positions. The meadow now follows the western foothill as a local clearing. A lower ridge and sloped valley fold cover the ground below it, using the same lighting as the surrounding terrain.

## Creative review

- Before and after, with clouds, fog, rain, snow, route and results placeholders switched off. [Desktop](before-after-desktop.png) · [Portrait](before-after-portrait.png)
- A. Grounded Alpine Mountain, B. Atmospheric Valley Mountain, and C. Above the Clouds use the same Alpine seed and geometry. [Desktop contact sheet](compositions-desktop.png) · [Portrait contact sheet](compositions-portrait.png)
- Alpine Peak, Emerald Giant and Twin Peaks in clear daylight. [Desktop archetypes](archetypes-desktop.png) · [Portrait archetypes](archetypes-portrait.png)
- Golden dawn, daylight, lavender dusk and midnight. [Lighting contact sheet](lighting-portrait.png)
- Complete Base Camp to Summit to final reveal, with no atmospheric concealment. [Desktop](ascent-and-reveal-desktop-clear.mp4) · [Portrait](ascent-and-reveal-portrait-clear.mp4)
- Complete above-the-clouds ascent and reveal. [Portrait recording](ascent-and-reveal-portrait-clouds.mp4) · [High-altitude still](above-the-clouds-portrait.png)
- Optional development results placement. [Desktop](results-desktop.png) · [Portrait](results-portrait.png)

## Implementation and verification

The [connected terrain generator](../../../environment/mountain-ground.ts) runs with seeded mountain generation. Its visible rim joins the original crest at both toes. Its painted surfaces continue past the bottom and sides of the supported views. The original footprint still defines route containment and high-elevation clipping. The reveal uses the same continuous ground as Base Camp, Ridge and Summit. The landscape no longer inserts or animates a separate screen-space ridge during the pullback.

The original background terrain and its depth motion remain. The lower slopes, near ridge and meadow project with the mountain, so their contacts stay aligned through camera movement and rotation. The reveal gives each side of the mountain more room while retaining uniform physical scale. Valley cloud banks use three projected elevations and independent drift. Clear weather leaves the connected silhouette exposed.

Run `npm run typecheck`, `npm run build` and `npm run start` from the repository root. The world check covers 240 seeded configurations. Browser verification covers nine archetype and seed combinations at both sizes, clear-weather fill, stage continuity, palette and weather changes, rotation, and reduced motion. [World checks](../iteration-3d/world-check.cjs) · [Browser runner](review.cjs)

Against a production server on port 3000, use `node design/review/iteration-3f-1/review.cjs verify 3000`. The same runner accepts `gallery`, `record` and `profile`. The browser runner accepts `DAILYPEAK_PLAYWRIGHT` and `DAILYPEAK_CHROME`. MP4 recording uses FFmpeg.

## Performance

The Task 003F harness samples Summit gameplay, cloud passage, the grand reveal, the final resting view and the complete ascent and reveal. The desktop test runs Chromium on the development machine at 1440 × 900, DPR 1 and High quality. The portrait test uses desktop Chromium at 390 × 844, DPR 3 and Balanced quality with 4× CPU throttling. The combined scenario includes rain, snow, wind, cloud cover and layered fog.

The terrain correction removes the reveal-only ridge and its independent transform. The new paths are generated once per mountain configuration and the camera moves them together. The lower details are culled outside the viewport. Color updates target the relevant SVG nodes directly.

For the portrait raster check, the same mobile viewport, CPU throttle and Balanced quality run again at DPR 1. Balanced can select a higher atmosphere painting cadence at the lower raster size, and the sample records actual paint rate. This is a renderer-load check on the same desktop host. [003F.1 full profile](performance.json) · [Portrait raster check](portrait-raster-control.json) · [Task 003F profile](../iteration-3f/performance.json)

Full sequence values are browser callbacks/s, camera updates/s, median atmosphere paints/s and callback p95 in milliseconds.

| Desktop Chromium | Task 003F | Task 003F.1 |
| --- | ---: | ---: |
| Ordinary weather | 57.5 / 55.2 / 60 / 16.9 | 59.2 / 56.9 / 60 / 16.8 |
| Combined weather | 52.0 / 49.9 / 56 / 33.4 | 56.6 / 54.5 / 59 / 33.2 |

| Emulated portrait at DPR 3 | Task 003F | Task 003F.1 |
| --- | ---: | ---: |
| Ordinary weather | 21.9 / 21.1 / 23 / 50.4 | 43.4 / 41.7 / 32 / 33.4 |
| Combined weather | 19.0 / 18.1 / 20 / 66.7 | 29.6 / 28.2 / 30 / 50.0 |

Combined-weather portrait pullback p95 improved from 83.4 ms to 50.1 ms in these production spot checks. At DPR 1 it reached 50.0 ms, with 30.3 camera updates per second compared with 27.1 at DPR 3. The complete sequence held a 50.0 ms p95 at both raster sizes. The older Task 003F samples came from a separate run, so the comparison measures the two builds as delivered. The raster check offers limited evidence that resolution explains the earlier slowdown. Combined portrait weather remains below a 60 Hz cadence.

## Known limitations

Terrain and atmospheric depth remain layered 2D projections. The connected ground is sized for the supported camera presets and development controls. The reveal zoom and elevation overrides can intentionally crop the outer foothills during review. No physical mobile device was available for profiling.
