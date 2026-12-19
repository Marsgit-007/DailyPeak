# Iteration 2 creative review

The same terrain seed, `04192`, carries through every capture. Desktop stills are 1440×900. Mobile stills are 390×844.

| Lighting phase | Desktop | Mobile |
| --- | --- | --- |
| Pre-dawn | [View](desktop-01-pre-dawn.png) | [View](mobile-01-pre-dawn.png) |
| Sunrise | [View](desktop-02-sunrise.png) | [View](mobile-02-sunrise.png) |
| Morning | [View](desktop-03-morning.png) | [View](mobile-03-morning.png) |
| Midday | [View](desktop-04-midday.png) | [View](mobile-04-midday.png) |
| Afternoon | [View](desktop-05-afternoon.png) | [View](mobile-05-afternoon.png) |
| Golden hour | [View](desktop-06-golden-hour.png) | [View](mobile-06-golden-hour.png) |
| Sunset | [View](desktop-07-sunset.png) | [View](mobile-07-sunset.png) |
| Twilight | [View](desktop-08-twilight.png) | [View](mobile-08-twilight.png) |
| Night | [View](desktop-09-night.png) | [View](mobile-09-night.png) |

- Inspector layouts · [Desktop](desktop-lab.png) and [mobile](mobile-lab.png)
- [Frozen Dawn](frozen-dawn-sunrise.mp4) · Pre-dawn through warm morning
- [The Last Light](last-light-sunset.mp4) · Golden hour through starry night

Both clips record the full journey at 2× playback speed.

## Verification

- Ran the production build and TypeScript check. Chrome verification covered playback, speed, looping, restart, scrubbing, manual override retention, independent moon and sun controls, moon phases, star density, reduced motion, hidden-tab clock handling, and clean preview.
- Confirmed that all ridgeline paths match throughout the timeline and after regenerating terrain and restoring seed `04192`.
- Sampled 4,107 consecutive one-minute steps across the six journeys and the full-day clock. The largest adjacent sky or ridge RGB-channel change was 1.82 levels out of 255. Also checked the midnight wrap and equivalent elapsed time delivered in different frame sizes.
- Checked desktop layouts at 1440×900 and 1024×768, and emulated mobile layouts at 390×844, 390×664, 320×640, and 844×390.

## Performance

A 4.6-second Blue Hour sample on the production build averaged 59.6 frame callbacks per second at 1440×900. At 390×844 with 4× Chrome CPU throttling it averaged 54.4. The 95th-percentile frame interval was 17.0 ms on desktop and 33.3 ms under throttling. Neither run changed a ridgeline path during playback. These are local Chrome measurements, with mobile hardware performance still to be measured.

## Design limits

The clock and orbits are art-directed. The moon phase is a user setting, with no astronomical calendar behind it. The simulated horizon follows viewport composition, so the exact moments of first and last light vary with the seed and aspect ratio. Weather, altitude and gameplay reactions remain future iterations. Mobile checks used Chrome emulation.
