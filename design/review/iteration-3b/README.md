# Task 003B creative review

The review uses DailyPeak’s existing SVG terrain, seed `04192`, and celestial lighting. Before captures were taken from Iteration 3. The corrected-weather captures use the Stress test setting for clear comparison. The clear-sky captures show the default Natural intensity.

| Scene | Desktop | Mobile |
| --- | --- | --- |
| Clear sky and foreground composition | [Before](before-desktop-clear.png) · [After](after-desktop-clear.png) | [Before](before-mobile-clear.png) · [After](after-mobile-clear.png) |
| Heavy rain | [Before](before-desktop-rain.png) · [After](after-desktop-rain.png) | [Before](before-mobile-rain.png) · [After](after-mobile-rain.png) |
| Heavy snow | [Before](before-desktop-snow.png) · [After](after-desktop-snow.png) | [Before](before-mobile-snow.png) · [After](after-mobile-snow.png) |
| Dense valley fog | [Before](before-desktop-fog.png) · [After](after-desktop-fog.png) | [Before](before-mobile-fog.png) · [After](after-mobile-fog.png) |
| Near-camera fog | [After](after-desktop-near-fog.png) | [After](after-mobile-near-fog.png) |
| Forced flock | [After](after-desktop-wildlife.png) | [After](after-mobile-wildlife.png) |
| Wind gust | [After](after-desktop-wind.png) | [After](after-mobile-wind.png) |

- [Desktop fog bank](fog-bank-desktop.mp4) · [Mobile fog bank](fog-bank-mobile.mp4)
- [Rain, snow, drifting leaves and a flock in motion](environment-in-motion.mp4)
- [Wind gust and direction reversal](wind-gust.mp4)
- Fog layers at the same camera angle · [Distant haze](fog-layer-distant.png) · [Valley mist](fog-layer-valley.png) · [Foreground fog](fog-layer-foreground.png) · [Near-camera fog](fog-layer-near.png)
- Camera pass frames · Desktop [covered](fog-bank-desktop-peak.png) and [revealed](fog-bank-desktop-after.png) · Mobile [covered](fog-bank-mobile-peak.png) and [revealed](fog-bank-mobile-after.png)
- [Pass Through Cloud still](after-desktop-pass-cloud.png) · [Emerge Above Clouds still](after-desktop-emerge.png)
- [Mobile controls above the active camera bank](mobile-fog-inspector.png)

## What caused the weak visibility

- The controls reached the renderer and precipitation paths changed in clean preview on desktop and mobile. At the heavy-rain baseline, 82 of 108 desktop rain anchors and 53 of 75 mobile anchors fell inside the viewport before depth masking. Reduced motion correctly froze both previews. The main gap was legibility and the ability to isolate an effect on demand.
- Distant rain was drawn at 0.69 CSS pixels and 23% opacity. Even the near layer stayed below 50% opacity. The bluish strokes were close to the sky’s value. Snow included subpixel marks and the closest flakes had a narrow size range. SVG depth stacking correctly hid distant particles behind the terrain, making those faint layers sparser in the final image.
- At heavy-rain settings the observed sway was about 3.4° and applied to small ridge-top trees. Clear and rainy presets rarely produced leaves, because leaf activity was authored for Autumn Passage. Turning on a visibility switch exposed the current weather’s effect; a zero-strength effect still produced no particles. The shared precipitation slider inherited its rain/snow mix from the automatic track, so the particle type could change as the journey evolved.
- Wildlife was scheduled rather than cued by the switch. The first possible ordinary event had a 4.5–16.5 second delay, with 33–85 second spacing. Low-frequency weather suppressed the event, and the ambient-light multiplier further weakened small line drawings. The baseline samples contained zero visible bird paths.
- Clouds shared a shallow contour and moved in a narrow band. Valley fog used soft shapes behind the terrain and had no layer in front of the closest geometry. Those choices preserved the silhouettes but gave the viewpoint little sense of passing through air.

## Corrections

Rain has longer, higher-contrast strokes, three depth-specific thicknesses and speeds, and off-screen recycling. Snow uses a wider scale range, visible depth differences and stronger sideways drift. Pine, grass and branch silhouettes near the viewport edges now respond directly to wind direction and gusts. A forced flock uses larger filled silhouettes, staggered spacing and animated wings. Automatic wildlife remains occasional.

Four independent fog layers cover distant haze, valley mist, foreground fog and the camera plane. Camera banks use seeded, overlapping radial-gradient shapes. They change position, scale and density over time. Fog colour follows the palette and celestial light. The camera plane is the last SVG layer, with the inspector and future interface above it. Every fog shape ignores pointer input.

## Controls

- **Weather** offers Off, Subtle, Natural, Dramatic and Stress test. Natural is the normal preview setting. Rain, snow, leaf, cloud, valley mist and wind controls can pin values over an automatic track. The shared precipitation slider remains available for the authored mix.
- **Diagnostics & test effects** displays the actual rendered counts, clock and motion status, quality and estimated callback rate. Its stationary-weather test buttons isolate a manual effect at the current hour. Force events exercise a flock, a gust or a fog bank immediately.
- **Spatial fog** controls the separate haze, foreground and camera layers. The existing **Fog density** controls valley mist. **Pass Through Cloud** moves a bank across the camera. **Emerge Above Clouds** lowers the bank and leaves a cloud deck beneath the view. These are visual previews and leave the lighting clock and terrain untouched.
- Reduced motion uses a still capture of a triggered bank or flock and freezes particle motion. Off and Subtle provide lower-intensity options. The individual switches remain available.

## Rendering verification

The production build and TypeScript checks passed. Chrome checks exercised visible SVG paths and positions in clean preview, reduced-motion stills, the first forced flock, wind reversal on foreground pines, camera-fog entry and clearing, hidden-tab suspension and resume, and rain pins while the automatic track was scrubbed. The inspector remained available during the fog pass. Mobile checks included portrait, 320-pixel width and landscape.

Each effect was captured at 0%, 50% and 100%. The comparison used a fixed seed, lighting hour and a still pose for particle and fog comparisons. Wind was exercised with the live foreground. The table reports the mean largest per-pixel RGB channel change on a 0–255 scale. Sparse details naturally occupy fewer pixels, so the movement clip complements the still measurements.

| Effect | 0% → 50% | 50% → 100% |
| --- | ---: | ---: |
| Rain | 5.574 | 5.713 |
| Snow | 5.103 | 3.499 |
| Falling leaves | 0.011 | 0.012 |
| Clouds | 5.885 | 3.192 |
| Valley mist | 5.399 | 2.979 |
| Forced flock | 0.066 | 0.039 |
| Distant haze | 3.922 | 3.611 |
| Foreground fog | 6.612 | 6.436 |
| Near-camera fog | 11.227 | 10.474 |
| Wind | 0.041 | 0.043 |

The complete camera passes were recorded at 1280×800 and 390×844. Mid-pass, the upper and lower thirds each changed by at least 24 channel levels across more than 94% of pixels in both clips. The horizon-coloured middle also changed, and its ridges softened visibly. At the end, at most 0.1% of any third still differed from the starting view by that threshold.

## Performance and limits

SVG uses a bounded pool of marks at each precipitation depth and six reusable fog banks. The banks use five feathered shapes each and move through transforms and opacity. Rendering quality controls particle counts and artwork cadence independently of the lighting clock.

The 4.7-second combined-effects profile ran rain, snow, clouds, valley mist, foreground fog and near-camera fog together. Desktop Chrome at 1440×900 measured 59.4 animation callbacks per second with a 16.8 ms 95th-percentile interval. Chrome mobile emulation at 390×844 with 4× CPU throttling measured 57.7 callbacks per second with a 17.1 ms 95th-percentile interval. The desktop High tier emitted 297 particle marks and the mobile Balanced tier emitted 210 in the sampled frame. Balanced intentionally paints the artwork less often than the browser calls back. Both profiles recorded zero ridge-path writes.

Fog is a stylised layered volume. Its banks use art-directed perspective, illumination and timing. Reduced-motion previews intentionally show a still bank, and the animated recordings were made with motion enabled. Testing was on local Chrome and emulated mobile, with physical-device and cross-browser performance still unverified.
