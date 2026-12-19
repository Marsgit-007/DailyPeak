# Iteration 3 creative review

Clean previews use terrain seed `04192`. Desktop captures are 1440×900. Mobile captures are 390×844. Each preset is shown at a time of day suited to that weather.

| Weather preset | Desktop | Mobile |
| --- | --- | --- |
| Clear skies | [View](desktop-01-clear.png) | [View](mobile-01-clear.png) |
| Partly cloudy | [View](desktop-02-partly-cloudy.png) | [View](mobile-02-partly-cloudy.png) |
| Overcast | [View](desktop-03-overcast.png) | [View](mobile-03-overcast.png) |
| Light mist | [View](desktop-04-light-mist.png) | [View](mobile-04-light-mist.png) |
| Dense valley fog | [View](desktop-05-dense-valley-fog.png) | [View](mobile-05-dense-valley-fog.png) |
| Light rain | [View](desktop-06-light-rain.png) | [View](mobile-06-light-rain.png) |
| Heavy rain | [View](desktop-07-heavy-rain.png) | [View](mobile-07-heavy-rain.png) |
| Light snowfall | [View](desktop-08-light-snow.png) | [View](mobile-08-light-snow.png) |
| Heavy snowfall | [View](desktop-09-heavy-snow.png) | [View](mobile-09-heavy-snow.png) |
| Distant storms | [View](desktop-10-distant-storm.png) | [View](mobile-10-distant-storm.png) |

Inspector layouts · [Desktop](desktop-lab.png) and [mobile](mobile-lab.png)

## Complete journeys

The recordings show live playback at 2× speed.

- [Frozen Dawn](frozen-dawn.mp4) · Cold sky, snowfall, and clearing morning light
- [Above the Storm](above-the-storm.mp4) · Overcast mountains, a passage of rain, and clearing skies
- [The Autumn Passage](the-autumn-passage.mp4) · A brief fall of leaves from golden hour into twilight
- [Moonlit Wilderness](moonlit-wilderness.mp4) · Valley mist and a small, distant flock in moonlight

## Implementation notes

- Weather presets combine continuously interpolated coverage, fog, wind, precipitation and ambient activity. Clouds and fog move at separate speeds by depth. The renderer composites weather behind and between the original ridges.
- A single visible-time scheduler drives the lighting clock and weather motion. Blends use elapsed time, and decorative motion pauses with tab visibility. Cloud and particle placement, tree placement, and wildlife timing all use seeded streams.
- SVG groups the particles by kind and depth. Each depth is capped at 36 rain marks, 34 flakes and 6 leaves in High quality, with fewer in Balanced and Low. Lower tiers also sample the artwork less often. Terrain geometry stays cached.

## Verification

- The production build and TypeScript checks passed. Browser checks covered weather blending and retargeting, lighting and star transmission, shared wind and tree sway, particle overlap and retirement, wildlife and leaves, fixed and adaptive quality, effect visibility, reduced motion, background suspension, preview controls and responsive layouts.
- Checked 7,200 adjacent samples on the six authored weather tracks. The largest weather-parameter step was 0.0056 on a 0–1 scale. With the lighting baseline held constant, the largest resulting sky-channel step was 0.21 on a 0–255 scale.
- Tested desktop layouts at 1440×900 and 1024×768, and emulated mobile layouts at 390×844, 320×640 and 844×390. Decoded all four 1280×800 H.264 clips and verified the dimensions of all 22 screenshots.

## Performance

The combined-effects test crossfaded heavy rain into heavy snow with cloud coverage at 94%, fog at 85%, wind-driven vegetation and lighting playback active. During a 4.7-second sample, desktop Chrome at 1440×900 averaged 52.6 frame callbacks per second in High quality. Chrome mobile emulation at 390×844 with 4× CPU throttling averaged 53.4 callbacks per second after selecting Low quality. The 95th-percentile callback interval was 33.3 ms in both runs. The test counted up to 126 concurrent rain and snow marks on desktop and 57 with mobile adaptation. The lower tier paints less often than callbacks arrive. Both runs recorded zero ridge-path writes. These local results support keeping the existing SVG approach.

## Known limitations

Weather is art-directed. The implementation uses layered translucency and atmospheric colour changes to suggest cloud shadows, rain curtains and snow reflection. It models airborne precipitation, with surface accumulation outside this iteration. Adaptive quality keeps its lower tier after sustained slow frames until the quality setting or device layout is re-evaluated. Local testing used Chrome, including mobile emulation and CPU throttling. Physical-device and cross-browser performance are still unmeasured.
