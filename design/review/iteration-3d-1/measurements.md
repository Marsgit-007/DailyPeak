# Task 003D.1 production measurements

The spot check used the existing Chromium profiler in clean preview at Full Mountain. The desktop viewport was 1440 × 900 at DPR 1 with High quality. The portrait viewport was 390 × 844 at DPR 3 with Balanced quality and 4× CPU throttling. The mountain seed was `ridge-4192` and the landscape seed was `04192`. Each sample lasted approximately 2.9 seconds.

Continuous lighting changes material colors while the camera stays fixed. Combined weather exercises overlapping rain and snow, moving sky and clouds, wind, valley fog and near-camera fog. The original Task 003D build was measured first. The original treatment was also measured in the Task 003D.1 build to give a closer control for the three proposals.

Each value is browser callbacks per second followed by p95 callback interval in milliseconds. Browser callback rate and the scene’s artwork cadence are separate measurements.

| Treatment | Desktop lighting | Desktop combined | Portrait lighting | Portrait combined |
| --- | ---: | ---: | ---: | ---: |
| Task 003D production baseline | 59.7 / 16.9 | 41.5 / 33.8 | 24.9 / 50.1 | 16.2 / 83.4 |
| Task 003D reference in the 003D.1 build | 59.7 / 17.1 | 42.9 / 33.5 | 38.3 / 33.7 | 27.1 / 50.1 |
| Soft Atmospheric | 60.0 / 17.2 | 42.2 / 33.6 | 43.9 / 50.0 | 31.0 / 50.1 |
| Sculpted Alpine | 60.0 / 17.0 | 37.7 / 50.0 | 43.9 / 33.6 | 26.4 / 50.2 |
| Monumental Minimalism | 60.0 / 17.1 | 41.1 / 33.8 | 50.4 / 33.4 | 30.3 / 50.0 |

Two frame-pacing differences prompted a targeted repeat. Sculpted Alpine and the same-build reference both reached a 50.0 ms p95 in desktop combined weather on the repeat, at 34.3 and 29.0 callbacks per second respectively. Soft Atmospheric and the reference also both reached a 50.0 ms p95 in portrait continuous lighting on the repeat, at 28.8 and 30.9 callbacks per second respectively. The relative p95 regressions from the first pass did not reproduce. Combined weather still exceeded a 16.7 ms frame interval on both test profiles for all treatments, including the reference.

These are clean-preview spot checks at one framing on desktop hardware. The raw samples include p99, long tasks, paint, raster and renderer cadence. [Raw samples](profiling) · [Profiler](../iteration-3c/profile.cjs) · [Previous Task 003D matrix](../iteration-3d/measurements.md)
