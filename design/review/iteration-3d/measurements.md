# Task 003D rendering measurements

These are Chromium production measurements on desktop hardware. Desktop used a 1440 × 900 viewport at DPR 1 and fixed High. Mobile used a 390 × 844 touch viewport at DPR 3, fixed Medium and 4× CPU throttling. The surrounding landscape seed was `04192`; the main mountain used the default Alpine Peak seed `ridge-4192`. Samples lasted 2.9 seconds after setup, except the 8.8-second Frozen Dawn journey. Frame intervals are browser callback intervals. Artwork FPS uses the renderer’s own counter. Missed slots are estimates against 60 Hz.

Every row compares the published 003C production baseline with the 003D build following the camera-culling changes. The additional delivery-build samples repeat the highest-risk cases after the small material-paint threshold and guide updates.

## Desktop · Full matrix

| Scenario | View | Callbacks/s | p95 ms | p99 ms | Missed slots | 003D artwork FPS |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Combined stress | preview | 60.0 → 59.3 | 16.8 → 16.8 | 16.8 → 33.2 | 0 → 2 | 56 |
| Combined stress | inspector | 59.7 → 50.1 | 16.8 → 33.4 | 17.8 → 49.9 | 1 → 29 | 56 |
| Full Frozen Dawn journey | preview | 59.6 → 59.6 | 16.8 → 16.8 | 17.1 → 17.2 | 4 → 4 | 60 |
| Full Frozen Dawn journey | inspector | 59.7 → 59.6 | 16.8 → 16.8 | 17.5 → 17.3 | 3 → 4 | 60 |
| Continuous lighting | preview | 60.0 → 59.7 | 17.2 → 16.8 | 17.4 → 17.5 | 0 → 1 | 60 |
| Continuous lighting | inspector | 60.0 → 59.7 | 17.0 → 16.8 | 17.4 → 17.7 | 0 → 1 | 60 |
| Clear sky | preview | 60.0 → 60.0 | 17.1 → 17.1 | 17.3 → 17.4 | 0 → 0 | 60 |
| Clear sky | inspector | 60.0 → 60.0 | 17.1 → 17.2 | 17.4 → 17.4 | 0 → 0 | 60 |
| Heavy rain | preview | 60.0 → 60.0 | 17.1 → 17.0 | 17.3 → 17.3 | 0 → 0 | 60 |
| Heavy rain | inspector | 60.0 → 60.0 | 17.2 → 17.1 | 17.4 → 17.4 | 0 → 0 | 60 |
| Heavy snow | preview | 60.0 → 60.0 | 17.1 → 17.1 | 17.3 → 17.3 | 0 → 0 | 60 |
| Heavy snow | inspector | 60.0 → 60.0 | 17.1 → 17.1 | 17.4 → 17.3 | 0 → 0 | 60 |
| Dense valley fog | preview | 60.0 → 60.0 | 17.1 → 17.1 | 17.3 → 17.2 | 0 → 0 | 60 |
| Dense valley fog | inspector | 60.0 → 60.0 | 17.2 → 17.2 | 17.3 → 17.4 | 0 → 0 | 60 |
| Maximum camera fog | preview | 60.0 → 60.0 | 17.1 → 17.1 | 17.3 → 17.2 | 0 → 0 | 60 |
| Maximum camera fog | inspector | 60.0 → 60.0 | 17.1 → 17.1 | 17.3 → 17.2 | 0 → 0 | 60 |
| Wildlife and wind | preview | 60.0 → 60.0 | 17.1 → 17.1 | 17.7 → 17.4 | 0 → 0 | 60 |
| Wildlife and wind | inspector | 60.0 → 60.0 | 17.1 → 17.1 | 17.2 → 17.3 | 0 → 0 | 60 |

## Desktop · Delivery-build spot checks

| Scenario | View | Callbacks/s | p95 ms | p99 ms | Missed slots | 003D artwork FPS |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Combined stress | preview | 60.0 → 54.2 | 16.8 → 33.3 | 16.8 → 33.4 | 0 → 17 | 59 |
| Combined stress | inspector | 59.7 → 51.1 | 16.8 → 33.4 | 17.8 → 33.5 | 1 → 26 | 55 |
| Full Frozen Dawn journey | preview | 59.6 → 59.7 | 16.8 → 16.8 | 17.1 → 17.2 | 4 → 3 | 60 |
| Full Frozen Dawn journey | inspector | 59.7 → 59.2 | 16.8 → 16.8 | 17.5 → 17.4 | 3 → 7 | 60 |
| Continuous lighting | preview | 60.0 → 60.0 | 17.2 → 16.8 | 17.4 → 16.9 | 0 → 0 | 60 |
| Continuous lighting | inspector | 60.0 → 59.7 | 17.0 → 16.8 | 17.4 → 17.4 | 0 → 1 | 60 |

## Emulated mobile · Full matrix

| Scenario | View | Callbacks/s | p95 ms | p99 ms | Missed slots | 003D artwork FPS |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Combined stress | preview | 56.9 → 46.3 | 17.3 → 33.6 | 50.0 → 66.3 | 9 → 40 | 30 |
| Combined stress | inspector | 51.1 → 48.1 | 33.4 → 33.4 | 50.3 → 34.0 | 26 → 35 | 31 |
| Full Frozen Dawn journey | preview | 59.2 → 58.2 | 17.1 → 17.1 | 17.3 → 33.5 | 7 → 16 | 30 |
| Full Frozen Dawn journey | inspector | 52.1 → 44.8 | 33.4 → 33.7 | 34.0 → 66.6 | 70 → 134 | 30 |
| Continuous lighting | preview | 59.7 → 60.0 | 17.0 → 17.1 | 17.3 → 17.3 | 1 → 0 | 30 |
| Continuous lighting | inspector | 57.9 → 57.6 | 17.1 → 17.3 | 33.4 → 33.4 | 6 → 7 | 30 |
| Clear sky | preview | 60.0 → 60.0 | 17.1 → 17.1 | 17.4 → 17.3 | 0 → 0 | 30 |
| Clear sky | inspector | 60.0 → 60.0 | 17.0 → 17.1 | 17.2 → 17.2 | 0 → 0 | 30 |
| Heavy rain | preview | 59.7 → 60.0 | 17.0 → 17.0 | 17.5 → 17.2 | 1 → 0 | 30 |
| Heavy rain | inspector | 60.0 → 60.0 | 16.9 → 17.0 | 17.1 → 17.2 | 0 → 0 | 30 |
| Heavy snow | preview | 60.0 → 60.0 | 17.0 → 16.9 | 17.3 → 17.3 | 0 → 0 | 30 |
| Heavy snow | inspector | 60.0 → 60.0 | 16.9 → 17.1 | 17.2 → 17.3 | 0 → 0 | 30 |
| Dense valley fog | preview | 60.0 → 60.0 | 17.0 → 17.0 | 17.1 → 17.3 | 0 → 0 | 30 |
| Dense valley fog | inspector | 60.0 → 60.0 | 17.0 → 17.0 | 17.3 → 17.3 | 0 → 0 | 30 |
| Maximum camera fog | preview | 60.0 → 60.0 | 17.1 → 17.1 | 17.3 → 17.2 | 0 → 0 | 30 |
| Maximum camera fog | inspector | 60.0 → 60.0 | 17.0 → 16.9 | 17.2 → 17.1 | 0 → 0 | 30 |
| Wildlife and wind | preview | 60.0 → 60.0 | 17.0 → 17.0 | 17.1 → 17.2 | 0 → 0 | 30 |
| Wildlife and wind | inspector | 60.0 → 60.0 | 17.0 → 16.9 | 17.3 → 17.0 | 0 → 0 | 30 |

## Emulated mobile · Delivery-build spot checks

| Scenario | View | Callbacks/s | p95 ms | p99 ms | Missed slots | 003D artwork FPS |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Combined stress | preview | 56.9 → 53.5 | 17.3 → 33.4 | 50.0 → 33.4 | 9 → 19 | 30 |
| Combined stress | inspector | 51.1 → 38.4 | 33.4 → 33.6 | 50.3 → 50.0 | 26 → 63 | 32 |
| Full Frozen Dawn journey | preview | 59.2 → 56.9 | 17.1 → 17.1 | 17.3 → 33.4 | 7 → 27 | 30 |
| Full Frozen Dawn journey | inspector | 52.1 → 42.0 | 33.4 → 33.7 | 34.0 → 50.2 | 70 → 159 | 30 |
| Continuous lighting | preview | 59.7 → 52.1 | 17.0 → 33.4 | 17.3 → 50.0 | 1 → 23 | 30 |
| Continuous lighting | inspector | 57.9 → 57.2 | 17.1 → 17.1 | 33.4 → 33.4 | 6 → 8 | 30 |

## Release check

The production release limits small material-colour deferral to overlapping heavy precipitation. Here are the matching lighting and stress cases.

| Device | Scenario | View | Callbacks/s | p95 ms | p99 ms | Missed slots | 003D artwork FPS |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Desktop | Continuous lighting | preview | 60.0 → 59.7 | 17.2 → 16.8 | 17.4 → 17.6 | 0 → 1 | 60 |
| Desktop | Continuous lighting | inspector | 60.0 → 59.7 | 17.0 → 16.8 | 17.4 → 17.3 | 0 → 1 | 60 |
| Desktop | Combined stress | preview | 60.0 → 59.3 | 16.8 → 16.8 | 16.8 → 32.4 | 0 → 2 | 60 |
| Desktop | Combined stress | inspector | 59.7 → 53.5 | 16.8 → 33.3 | 17.8 → 33.5 | 1 → 19 | 54 |
| Emulated mobile | Continuous lighting | preview | 59.7 → 60.0 | 17.0 → 17.1 | 17.3 → 17.2 | 1 → 0 | 30 |
| Emulated mobile | Continuous lighting | inspector | 57.9 → 57.3 | 17.1 → 17.3 | 33.4 → 33.8 | 6 → 8 | 30 |
| Emulated mobile | Combined stress | preview | 56.9 → 54.2 | 17.3 → 33.3 | 50.0 → 50.4 | 9 → 17 | 30 |
| Emulated mobile | Combined stress | inspector | 51.1 → 52.1 | 33.4 → 33.4 | 50.3 → 33.9 | 26 → 23 | 33 |
