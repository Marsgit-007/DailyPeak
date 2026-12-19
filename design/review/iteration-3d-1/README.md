# Alpine Peak artistic review

In Atmosphere Lab, open **Main Mountain**, choose **Alpine Peak**, and use **Alpine treatment** to switch among Soft Atmospheric, Sculpted Alpine, Monumental Minimalism, and the Task 003D reference. Soft Atmospheric is the starting treatment. The three proposals share the same starting seed, route, landmarks, lighting and camera for each comparison.

- [Desktop comparison](alpine-treatments-desktop.png) and [portrait comparison](alpine-treatments-mobile.png) show all four camera presets with matching conditions.
- [Daylight and moonlight](alpine-lighting.png) compares all three treatments at the Summit.
- [Cloud across the mountain](desktop-soft-cloud.png) shows Soft Atmospheric in the existing overcast weather.
- [Task 003D before and after](alpine-before-after.png) includes the original camera compositions alongside the three refinements.

## Full-size previews

| Camera | Soft Atmospheric | Sculpted Alpine | Monumental Minimalism |
| --- | --- | --- | --- |
| Base Camp | [Desktop](desktop-soft-base.png) · [Mobile](mobile-soft-base.png) | [Desktop](desktop-sculpted-base.png) · [Mobile](mobile-sculpted-base.png) | [Desktop](desktop-monumental-base.png) · [Mobile](mobile-monumental-base.png) |
| Ridge | [Desktop](desktop-soft-ridge.png) · [Mobile](mobile-soft-ridge.png) | [Desktop](desktop-sculpted-ridge.png) · [Mobile](mobile-sculpted-ridge.png) | [Desktop](desktop-monumental-ridge.png) · [Mobile](mobile-monumental-ridge.png) |
| Summit | [Desktop](desktop-soft-summit.png) · [Mobile](mobile-soft-summit.png) | [Desktop](desktop-sculpted-summit.png) · [Mobile](mobile-sculpted-summit.png) | [Desktop](desktop-monumental-summit.png) · [Mobile](mobile-monumental-summit.png) |
| Full Mountain | [Desktop](desktop-soft-full.png) · [Mobile](mobile-soft-full.png) | [Desktop](desktop-sculpted-full.png) · [Mobile](mobile-sculpted-full.png) | [Desktop](desktop-monumental-full.png) · [Mobile](mobile-monumental-full.png) |

## Implementation

All three treatments use asymmetric crests, connected ridges, sloping meadows and a sheltered campsite. Soft Atmospheric uses low-contrast relief and gentle joins. Sculpted Alpine adds stronger shadow and more exposed ribs along the snowline. Monumental Minimalism uses broader faces, fewer accents and a simpler snow boundary.

The [Alpine generator](../../../environment/alpine-artwork.ts) samples authored crests into the same footprint used for rendering and containment. Seeded perturbations vary the silhouette and vegetation. The original world-space route, elevation zones, camera anchors and scenic targets carry through. The Ridge composition opens toward the valley, and the Full Mountain preset gives the crest more room on both desktop and portrait.

The [surface renderer](../../../environment/main-mountain-renderer.tsx) uses clipped SVG layers for broad rock faces, a clearing, foothills and irregular snow cover. Cached geometry responds to lighting through the existing material painter. The lower apron fades into the existing valley layers. Clouds, precipitation, wildlife, wind and near-camera fog use the existing atmosphere and depth order. The treatments introduce no new filters or per-frame geometry.

The reference set informed the balance of sky and land, the tones of receding ridges and the size of the campsite against the mountain. [Nine source references](../../concept_art)

## Verification and scope

The geometry check covers 240 seeded configurations across the three proposals, the original Alpine, Emerald Giant and Twin Peaks. It checks determinism, route containment, stable anchors, zero-snow culling and responsive framing. The browser checks covered inspector controls, lighting, wind, wildlife, rain, snow and near-camera fog in desktop Chromium and portrait mobile emulation. [Geometry check](../iteration-3d/world-check.cjs) · [Browser regression check](../iteration-3d/verify.cjs) · [Preview runner](capture.cjs)

Continuous lighting and combined weather were profiled in the production build. [Performance measurements](measurements.md)

From the repository root, run `npm run typecheck`, `npm run build` and `npm run start`. Run `node design/review/iteration-3d/world-check.cjs` for the world checks and `node design/review/iteration-3d-1/capture.cjs 3000` to regenerate the previews. The capture script accepts `DAILYPEAK_PLAYWRIGHT` and `DAILYPEAK_CHROME` overrides. The second positional argument redirects the images to a review folder.

The scene is a static composition with a world-space route. The portrait Full Mountain view lets the lower apron run to the screen edges. Mobile measurements use CPU-throttled desktop Chromium. The choice of treatment for Emerald Giant and Twin Peaks and the start of Task 003E are pending creative approval.
