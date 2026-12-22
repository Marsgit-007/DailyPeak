# DailyPeak

Atmosphere Lab is a standalone landscape, lighting and weather editor for DailyPeak’s Living Mountain. Task 003D adds a persistent seeded main mountain to the surrounding ranges. Base Camp, Ridge, Summit and Full Mountain frame the same terrain.

## Run locally

Use Node.js 20.9 or newer.

```sh
npm ci
npm run dev
```

Open [DailyPeak](http://localhost:3000/) for the official three-stage expedition (Base Camp → Ridge → Summit, universal timing, no mode selection). The committed publication manifest is intentionally empty during development, so `/` shows a resting/unavailable message until an operator publishes an approved edition (see `content/private-content.md`); previously saved Base Camp attempts resume on their original branch. For repeatable review, use the [Impossible fixture](http://localhost:3000/dev/gameplay?mode=impossible), which keeps separate saved attempts by date. The [three-stage fixture](http://localhost:3000/dev/gameplay) and [Atmosphere Lab](http://localhost:3000/lab) are development-only and return 404 in production. Answer keys for the released edition are readable in client code by design for this casual launch — there is no anti-cheat claim — while future/unpublished content stays server-side and is never bundled.

Run `npm test` for gameplay regressions, `npm run typecheck` for the TypeScript check, or `npm run build` followed by `npm start` for a production preview.

## Using the lab

- **Environmental intensity** offers Off, Subtle, Natural, Dramatic and Stress test. Natural is the everyday preview. Per-effect rain, snow and leaf sliders pin those quantities independently of the weather track.
- **Diagnostics & test effects** reports the rendered environment and lets you cue rain, snow, a gust, a flock, leaves, valley fog or cloud formation immediately. **Spatial fog** controls distant haze, foreground fog and near-camera banks. Valley mist uses the existing **Fog density** slider. Use **Force Fog Bank** or either cloud preview to review the camera layer.
- **Environmental journey** cues one of six authored previews and pairs its lighting and weather tracks. Use **Lighting journey** to keep that pairing or choose an existing lighting-only timeline. Play and scrub as before. Pausing holds the authored time and weather mix in place while ambient motion continues.
- **Weather** selects among ten presets or follows the environmental journey. Choosing a preset turns off automatic weather and blends over the configured transition duration. This leaves the lighting clock at its current position. Sliders override individual values, including coverage, opacity, cloud speed, fog, and precipitation. **Restore weather values** clears the overrides. A new preset or environmental journey clears overrides to show its authored settings.
- **Wind & living details** controls wind speed, direction, gusts, vegetation density and wildlife frequency. Wind direction specifies where the air moves. 0° moves toward the right of the scene, 180° toward the left, and 90° and 270° bias motion down and up. Leaves appear on The Autumn Passage.
- **Effect visibility & quality** provides separate switches for clouds, fog, rain, snow, vegetation, leaves and wildlife. These switches hide individual drawings while weather continues shaping illumination. Adaptive quality starts at a device-appropriate tier and reduces draw frequency and effect counts after sustained slow frames. The fixed tiers are useful for creative comparisons.
- In **Automatic**, choose a curated journey or **Full day**, then play or scrub the clock. The six journeys start and finish at different times, with 27–39 seconds of playback at 1×. Choosing a journey cues its start, and scrubbing pauses playback. **Restart journey** returns to the start at the current play or pause state. Looping reverses shorter journeys at their endpoints for a smooth preview. The full-day clock wraps through midnight.
- **Manual** holds a separate lighting composition. Its sky stops, sunlight intensity and warmth, sun and moon coordinates, and haze remain saved when switching modes. Returning to Automatic restores the previous clock position and leaves it paused. Body sizes, moon phase and moonlight, dual visibility, star density and glow apply in both modes. **Solar arc height** changes the automatic sun path.
- Lavender Dusk, Golden Dawn, Glacier Morning and Midnight Ascent remain available. In Manual they apply the original base palette, and **Custom sky gradient** overrides its three stops. Automatic applies the authored journey lighting, with a restrained tint from the selected non-default palette. Changing that tint retains the manual sky override. Select **Show moon alongside sun** to allow both bodies above the ranges at once.
- Set the number of mountain layers from two to nine and adjust ridge height and ruggedness. Enter a seed to reproduce the terrain, or use **Regenerate** for a new seed with the current settings. An empty seed uses the default terrain.
- With **Parallax preview** enabled, move the pointer or drag directly on the landscape on touch screens. Each ridge moves according to its depth. Under reduced motion, playback starts paused, weather presets settle immediately, and the scene uses still clouds, fog and precipitation. Parallax, twinkle, wind sway and wildlife animation are disabled. Scrubbing and starting timeline playback remain available as explicit actions.
- Use **Hide controls**, or press **V**, for an artwork preview. Press **V** or **Escape** to restore the controls. On touch screens the restore button stays visible. **Reset** restores the initial preset, seed and settings.
- Open **Cinematic Reveal** and choose **Play complete cinematic** to preview the traversal-to-mountain handoff, Snowball’s arrival and the final pullback. Choose an environmental mood or mountain variant, inspect a phase, or use **Clean preview** to watch with the inspector hidden. The destination slider applies to the next play or phase inspection.
- Open **Cinematic Camera** to preview a climb between Base Camp, Ridge and Summit or play the complete ascent. The ascent timeline, zoom, speed, duration, easing and cloud traversal are independent of lighting playback. **Show camera path** displays the scenic camera route and target. **Reduced-motion preview** uses stable cuts for stage changes. The separate **Main Mountain** inspector retains Full Mountain for development review.
- Open **Summit Reveal** to rise from the Summit gameplay view and pull back to the final composition. **Preview complete ascent and reveal** links all four viewpoints. Cloud traversal follows the current atmosphere. The development presets explicitly set lighting and weather for comparison. Toggle the flag, completed route and results safe area independently, or use **Skip to final composition**.

## Implementation decisions

- [The main mountain](environment/main-mountain.ts) is generated in world coordinates and cached independently of the atmospheric timeline. The Main Mountain inspector offers three archetypes, independent seed and material controls, four camera presets, manual framing and development guides. Use **Show main mountain** to return to the surrounding-world preview. The clean preview hides inspector and guides together. [Geometry, camera and documentation alignment](docs/20-main-mountain-and-cinematic-camera.md)
- The [cinematic controller](environment/cinematic-camera.ts) evaluates an elapsed-time camera path through the same seeded world. Responsive projection and depth-plane transforms update outside React. Art direction is based on Monumental Minimalism with softer relief. The active camera elevation changes the position of valley fog and scenery and moves the lower foreground out of view.
- [Terrain generation](environment/terrain.ts) uses independent seeded streams for the ridges. The SVG paths are memoised by geometry settings and viewport aspect. Stars use a separate stream derived from the same terrain seed.
- The [lighting evaluator](environment/lighting.ts) is pure TypeScript. It eases between authored [colour and illumination keyframes](environment/journeys.ts) while analytic sun and moon curves continue moving across the keyframe boundaries. The moon uses an independent orbit and a geometric phase shape. Star visibility follows ambient light, with a few slow twinkle bands during playback.
- The [presentation clock](environment/clock.ts) advances by elapsed visible time. [Playback](environment/playback.ts) drives both lighting and weather, cancels its pending frame when the tab is hidden, resumes from a fresh timestamp, and bounds individual frame deltas after a stall. The clock is independent of gameplay.
- [Weather state](environment/weather.ts) interpolates numeric parameters and wind vectors. A manual transition begins from the current mix, so retargeting during a blend stays continuous. [Environmental journeys](environment/environment-journeys.ts) provide separate weather tracks. Their progress follows the selected clock span and remains scrubbable. The weather runtime integrates wind over elapsed time for advection and assigns a quality tier independently of scene state.
- [Weather lighting](environment/weather-lighting.ts) composes over the celestial lighting state. Cloud, fog and precipitation alter visibility, ambient colour, direct light and star transmission. Snow reflects cool ambient light. Fog takes colour from the current sun and moon. Each effect occupies its own depth without changing terrain paths.
- The [SVG renderer](environment/landscape.tsx) draws both bodies behind the terrain and uses separate gradients for broad horizon scattering, sky glow, and haze between ranges. [Ambient artwork](environment/ambient-art.ts) uses seeded clouds, anchored tree sway and sparse bird schedules. [Bounded particle pools](environment/particle-buffer.ts) draw into three Canvas 2D depth planes, and [cached fog banks](environment/fog-buffer.ts) render across the camera plane. Both effects retain SVG fallbacks. The renderer and clock readout update directly during playback. React handles settings, structural changes and layout.
- [Frame pacing](environment/frame-timing.ts) keeps artwork updates aligned to a fixed cadence and tracks raw callback intervals separately. The weather inspector offers Auto, High, Medium and Low. Auto adjusts detail from sustained frame measurements. The diagnostics section shows artwork FPS and callback FPS separately and can isolate individual renderers for profiling.
- Mobile framing preserves the layered composition and keeps both celestial discs circular. Parallax uses bounded SVG transforms and recentres when the tab is hidden.
- The [foundation tokens and curated palettes](environment/palettes.ts) follow the approved DailyPeak colours. The artwork uses coordinated environmental colours and shade variations. The parchment inspector is development UI.
- The nine references were supplied in [design/concept_art](design/concept_art). They informed the sky proportions, layered depth and restraint. Every landscape element is drawn by the renderer.

## Creative review

- [Task 003G close camera and kinetic ascent preview](design/review/iteration-3g/README.md)

Open **Kinetic Ascent** to compare world scale and camera magnification independently. The lab starts at the tent with a 10× world and 2× gameplay camera. **Perfect ascent** simulates ten correct answers and settles at Summit. **Complete close ascent and reveal** runs the full cinematic separately. The altitude scale uses fictional metres.
- [Task 003F.1 terrain grounding, clear-weather comparisons and recordings](design/review/iteration-3f-1/README.md)
- [Task 003F Above the Clouds recordings, contact sheets and performance](design/review/iteration-3f/README.md)
- [Task 003E continuous ascent, recordings, verification and performance](design/review/iteration-3e/README.md)
- [Task 003D.1 Alpine treatments and artistic review](design/review/iteration-3d-1/README.md)
- [Task 003D main mountain gallery, verification and performance comparison](design/review/iteration-3d/README.md)
- [Task 003C rendering performance, benchmark harness and creative comparisons](design/review/iteration-3c/README.md)
- [Task 003B before-and-after gallery, recordings and root-cause analysis](design/review/iteration-3b/README.md)
- [Iteration 3 weather gallery, recordings and performance notes](design/review/iteration-3/README.md)
- [Iteration 2 phase gallery, videos, verification and performance notes](design/review/iteration-2/README.md)

### Iteration 1 reference captures

- [Desktop · Lavender Dusk](design/review/desktop-lavender.png)
- [Desktop · Glacier Morning](design/review/desktop-glacier.png)
- [Desktop artwork preview · Midnight Ascent](design/review/preview-midnight.png)
- [Mobile · Lavender Dusk](design/review/mobile-lavender.png)
- [Mobile artwork preview · Golden Dawn](design/review/mobile-preview-golden.png)

