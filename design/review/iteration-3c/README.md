# Task 003C rendering performance

## Reproduction

The runs use DailyPeak seed `04192` in locally installed Chromium through Playwright and Chrome DevTools Protocol. Desktop uses 1440×900 at DPR 1, fixed High quality and ordinary CPU speed. Mobile uses a 390×844 touch viewport at DPR 3, fixed Medium quality and 4× CPU throttling. These are desktop hardware and browser emulation measurements.

The matrix covers clear skies, continuous lighting, heavy rain, heavy snow, dense valley fog, maximum near-camera fog, wildlife in strong wind, combined effects, and Frozen Dawn from beginning to end at 4×. Each case runs in clean preview and with the inspector and diagnostics open. Standard samples last 2.9 seconds after setup. The full journey sample lasts 8.8 seconds. Each case starts on a fresh page. Production is the application baseline. Desktop development is a separate comparison.

The [profiling harness](profile.cjs) takes a command, run label, port and device. Use a local Playwright installation and Chrome or Chromium. Point `DAILYPEAK_PLAYWRIGHT` at the Playwright module if it is outside the project, and set `DAILYPEAK_CHROME` to override the browser executable. FFmpeg is used only for recording.

```powershell
npm run build
npm run start
node design/review/iteration-3c/profile.cjs profile local-production 3000 both
```

For the same measurements in development, start `npm run dev -- --port 3001` in a separate terminal, then run `node design/review/iteration-3c/profile.cjs profile local-development 3001 desktop`. Other harness commands are `input`, `still`, `record` and `soak`. Run the performance cases sequentially to avoid sharing browser rendering load across experiments.

The JSON files include average callback FPS, median, p95 and p99 callback interval, missed slots against 60 Hz, long tasks, main-thread utilisation, script, layout, style, paint and raster durations, minor and major GC trace events, heap snapshots, React commit counts, SVG and document node counts, DPR, and particle counts. Trace buckets report elapsed event time per elapsed second. Raster events can run on separate threads, and the buckets should be read individually. React actual durations are available when the development renderer exposes them. These short samples describe this workload and setup.

## Root causes

- The original renderer scheduled browser callbacks separately from artwork updates. Medium obtained about 30 artwork updates per second from a `31 ms` elapsed gate even when callbacks arrived at 60 Hz. Low used a `45 ms` gate, which typically delivered 20 artwork updates per second at 60 Hz. Both gates moved their deadline to the last actual paint, so delays could shift the cadence.
- The combined production scene raised desktop inspector p95 and p99 to 33.4 and 49.9 ms. The throttled mobile inspector reached 50.1 and 66.7 ms. Clear-sky preview on both devices was close to 60 callbacks per second. Mobile lighting in the inspector also reached 50.0 ms p95 without heavy precipitation. The trace points to scene and inspector style and paint work as well as particle scripting.
- In the combined desktop preview ablations, suppressing precipitation reduced measured script time from 139 to 67 ms per second. Suppressing camera fog reduced raster event time from 59 to 36 ms per second. These short ablations isolate practical sources of cost. The mobile precipitation ablation reduced script time from 226 to 168 ms per second. Mobile raster results were more variable.
- The original clean preview had zero React commits in most samples. Opening diagnostics added approximately 11–12 commits in 2.9 seconds, and development made those commits more expensive. Chrome’s trace still placed the sustained load in style, paint and effects. GC appeared during both versions, with no evidence of a per-frame React render or repeated terrain generation driving the stutter.

## Implementation

- The existing shared animation callback advances the lighting clock and weather together. It records the raw visible callback interval and bounds simulation deltas separately. A fixed paint deadline skips expired slots without shifting the grid. Playback-speed changes update a ref, preserving the clock and weather state. Hidden tabs cancel decorative callbacks and resume from a fresh timestamp.
- SVG still owns terrain, the sky, celestial artwork, clouds, valley mist, foreground fog, vegetation and wildlife. Terrain paths remain memoised by the original seed and geometry inputs. SVG colours, opacity and transforms are written on their consuming elements, limiting document-wide style invalidation. The inspector timeline stops writing while hidden or outside the scroll area. The diagnostics graph and summary update approximately 2.5 times per second.
- Rain, snow and leaves use Canvas 2D batches inside the original three SVG depth slots. The same seeded pools, world positions, depth occlusion, wind, shape sizes and recycling are retained, with the Canvas path assembled numerically. The closest fog uses cached, tinted bank sprites drawn into a capped-resolution buffer above the landscape and below the inspector. It retains the seeded lobes, their independent transforms, lighting colour and entry/exit envelopes. SVG fallback paths remain available when Canvas is unavailable. Add `/?particles=svg&camera=svg` to compare the two renderers with the same scheduler, or set that suffix through `DAILYPEAK_QUERY` in the harness.
- Auto uses sustained callback intervals and cooldowns to lower or recover detail. Particle density eases toward the selected tier, and camera and particle buffers cap effective DPR. High targets 60 artwork updates per second. Medium also targets 60 at modest raster loads and uses a steady 30 when the viewport and DPR imply a large raster or hardware concurrency is limited. Low targets a steady 30. Environmental time, intensity and terrain remain independent of the selected quality.
- Diagnostics show the callback rate and artwork rate separately, a frame-time history, median and p95, estimated missed 60 Hz slots, the active renderers, particle counts, DPR and pause/suspend status. The profiling switches can isolate SVG lighting writes, precipitation, the nearest fog and vegetation motion while leaving the simulation running.

## Production results

| Scenario | Callbacks/s before → after | p95 before → after | p99 before → after |
| --- | ---: | ---: | ---: |
| Desktop, combined, preview | 55.9 → 60.0 | 33.2 → 16.8 ms | 33.6 → 16.8 ms |
| Desktop, combined, inspector | 52.1 → 59.7 | 33.4 → 16.8 ms | 49.9 → 17.8 ms |
| Emulated mobile, lighting, inspector | 32.2 → 57.9 | 50.0 → 17.1 ms | 83.4 → 33.4 ms |
| Emulated mobile, combined, inspector | 28.0 → 51.1 | 50.1 → 33.4 ms | 66.7 → 50.3 ms |
| Emulated mobile, complete journey, inspector | 34.8 → 52.1 | 50.0 → 33.4 ms | 50.6 → 34.0 ms |

The emulated mobile Medium setting drew about 30 artwork frames per second. Compared with the original 31 ms elapsed gate, the new 30 Hz deadline stays on a fixed grid. In the combined preview the callback average was essentially flat and p95 improved from 33.2 to 17.3 ms. The short sample still contained a 50.0 ms p99 interval, up from 33.4 ms. The heaviest emulated cases can still miss refresh slots.

In clean desktop skies, measured style work fell from 102 to 19 ms per second. In clear mobile preview it fell from 290 to 47 ms per second, with the same callback rate. In the combined desktop inspector, main-thread utilisation fell from 68.2% to 58.4%, and paint events fell from 230 to 106 ms per second. In the combined mobile inspector, utilisation fell from 99.8% to 86.6%, and paint events fell from 357 to 166 ms per second. The combined runs kept precipitation and camera fog enabled.

Full results by scenario and build are in the [measurement matrix](measurements.md). The underlying metrics are available for [desktop production before](before-production-desktop.json) and [after](after-production-desktop.json), [mobile production before](before-production-mobile.json) and [after](after-production-mobile.json), and [desktop development before](before-development-desktop.json) and [after](after-development-desktop.json).

## Renderer comparison

With the optimised scheduler in both versions, the hybrid renderer reduced desktop combined-inspector p99 from 33.3 to 17.8 ms and missed refresh slots from four to one versus the SVG fallback. Mobile results favoured SVG in this short A/B. In clean preview, SVG reached 60.0 callbacks/s with a 17.3 ms p99, compared with 56.9 and 50.0 ms for Canvas. With the inspector open, p95 was similar at 33.3–33.4 ms, and SVG missed 13 slots compared with Canvas’s 26. Both painted the mobile artwork at approximately 30 FPS. The hybrid renderer keeps particle drawing bounded and retains the stronger desktop frame pacing in this sample. The mobile result warrants longer runs on physical devices before choosing a device-specific default. [Desktop SVG comparison](after-svg-variant-desktop.json) · [Mobile SVG comparison](after-svg-variant-mobile.json)

## Input and browser checks

A 102-keystroke input probe ran with combined effects active. Desktop input-to-next-callback p95 went from 9.9 to 10.5 ms and maximum from 38.2 to 12.0 ms. Emulated mobile p95 went from 9.6 to 13.8 ms and maximum from 79.6 to 19.5 ms. This measures the first animation callback after input, with no scoring code involved. [Desktop before](before-desktop-input.json) · [Desktop after](after-desktop-input.json) · [Mobile before](before-mobile-input.json) · [Mobile after](after-mobile-input.json)

Browser checks covered unchanged seeded terrain during lighting and weather changes, playback-speed changes, clean preview, mobile controls and overlay hit testing, reduced-motion emulation and quality changes. A synthetic visibility change exercised suspension and resumption. The scheduler checks also exercised 30–120 Hz callback cadences and Auto’s downgrade, cooldown and recovery logic. Type checking and the production build passed.

The 120-second emulated mobile run looped Frozen Dawn in clean preview. After forced garbage collection, heap usage was 5.75 MiB at startup and 6.01 MiB at the end, with the final three samples within 0.02 MiB. Settled DOM nodes and event listeners stayed at 1,818 and 427 throughout. A second 65-second run measured 58.6–58.8 callbacks per second and a 17.1 ms p95 across all five full intervals, with forced collection excluded from those intervals. Neither short run showed progressive degradation. [Memory samples](after-mobile-soak.json) · [Extended pacing samples](after-pacing-mobile-soak.json)

## Creative review

The before-and-after recordings use the same combined stress scene on each viewport. The clean stills use reduced motion to freeze the same composition. The recordings sample browser output at the indicated file rate. Use the measured callback and artwork rates to assess pacing.

| Viewport | Clean stills | Motion recordings |
| --- | --- | --- |
| Desktop | [Before](before-desktop.png) · [After](after-desktop.png) | [Before](before-desktop.mp4) · [After](after-desktop.mp4) |
| Emulated mobile | [Before](before-mobile.png) · [After](after-mobile.png) | [Before](before-mobile.mp4) · [After](after-mobile.mp4) |

## Physical-device follow-up

Repeat the normal-intensity and stress runs on a midrange Android phone in Chrome, an iPhone in Safari, and a representative 60 Hz desktop. Include at least one high-refresh device, a battery-saving run, and several minutes after the phone warms up. Record the actual display rate and DPR. Compare visible fog and rain pacing, input latency, GPU/raster memory, and Auto’s transitions under thermal pressure. Browser CPU throttling does not reproduce mobile GPU, compositor or thermal behaviour.

The 60 Hz missed-slot estimate uses callback timing as a proxy and cannot establish whether the compositor presented a frame. The headless traces report JavaScript heap and DOM data. GPU memory and compositor presentation require device traces. Fixed 60 FPS Medium was also tested in a pilot. On the throttled mobile combined preview it delivered 39.8 browser callbacks per second with a 33.6 ms p95, which motivated the 30 FPS artwork target at high raster load. [Mobile pilot](pilot-production-mobile.json)
