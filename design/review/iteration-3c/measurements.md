# Frame-pacing measurements

Frames are browser animation callbacks. Artwork updates can use a deliberately lower cadence. Frame intervals are median / p95 / p99 in milliseconds. Missed slots are estimates against 60 Hz. Setup and interpretation are in the [performance report](README.md).

## Production desktop

| Scenario | View | Callback FPS before → after | Frame intervals before | Frame intervals after | Missed slots before → after | Artwork FPS after |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| clear | preview | 60.0 → 60.0 | 16.7 / 16.8 / 17.3 | 16.7 / 17.1 / 17.3 | 0 → 0 | 60 |
| clear | inspector | 59.7 → 60.0 | 16.7 / 16.9 / 17.6 | 16.7 / 17.1 / 17.4 | 1 → 0 | 60 |
| lighting | preview | 60.0 → 60.0 | 16.7 / 17.1 / 17.3 | 16.7 / 17.2 / 17.4 | 0 → 0 | 60 |
| lighting | inspector | 60.0 → 60.0 | 16.7 / 17.1 / 17.2 | 16.7 / 17.0 / 17.4 | 0 → 0 | 60 |
| rain | preview | 59.7 → 60.0 | 16.7 / 17.0 / 17.3 | 16.7 / 17.1 / 17.3 | 1 → 0 | 60 |
| rain | inspector | 60.0 → 60.0 | 16.7 / 17.0 / 17.3 | 16.7 / 17.2 / 17.4 | 0 → 0 | 60 |
| snow | preview | 60.0 → 60.0 | 16.7 / 17.2 / 17.4 | 16.7 / 17.1 / 17.3 | 0 → 0 | 60 |
| snow | inspector | 59.7 → 60.0 | 16.7 / 17.2 / 17.5 | 16.7 / 17.1 / 17.4 | 1 → 0 | 60 |
| valley | preview | 59.7 → 60.0 | 16.7 / 17.1 / 17.3 | 16.7 / 17.1 / 17.3 | 1 → 0 | 60 |
| valley | inspector | 60.0 → 60.0 | 16.7 / 17.1 / 17.3 | 16.7 / 17.2 / 17.3 | 0 → 0 | 60 |
| Maximum camera fog | preview | 60.0 → 60.0 | 16.7 / 16.9 / 17.2 | 16.7 / 17.1 / 17.3 | 0 → 0 | 60 |
| Maximum camera fog | inspector | 60.0 → 60.0 | 16.7 / 17.1 / 17.4 | 16.7 / 17.1 / 17.3 | 0 → 0 | 60 |
| Wildlife and wind | preview | 59.7 → 60.0 | 16.7 / 17.1 / 17.4 | 16.7 / 17.1 / 17.7 | 1 → 0 | 60 |
| Wildlife and wind | inspector | 60.0 → 60.0 | 16.7 / 17.1 / 17.3 | 16.7 / 17.1 / 17.2 | 0 → 0 | 60 |
| combined | preview | 55.9 → 60.0 | 16.7 / 33.2 / 33.6 | 16.7 / 16.8 / 16.8 | 12 → 0 | 60 |
| combined | inspector | 52.1 → 59.7 | 16.7 / 33.4 / 49.9 | 16.7 / 16.8 / 17.8 | 23 → 1 | 59 |
| journey | preview | 60.0 → 59.6 | 16.7 / 16.8 / 17.1 | 16.7 / 16.8 / 17.1 | 0 → 4 | 60 |
| journey | inspector | 59.9 → 59.7 | 16.7 / 16.8 / 17.0 | 16.7 / 16.8 / 17.5 | 1 → 3 | 60 |

## Production mobile emulation

| Scenario | View | Callback FPS before → after | Frame intervals before | Frame intervals after | Missed slots before → after | Artwork FPS after |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| clear | preview | 60.0 → 60.0 | 16.7 / 17.1 / 17.2 | 16.7 / 17.1 / 17.4 | 0 → 0 | 30 |
| clear | inspector | 60.0 → 60.0 | 16.7 / 17.1 / 17.5 | 16.7 / 17.0 / 17.2 | 0 → 0 | 30 |
| lighting | preview | 60.0 → 59.7 | 16.7 / 17.0 / 17.4 | 16.7 / 17.0 / 17.3 | 0 → 1 | 30 |
| lighting | inspector | 32.2 → 57.9 | 33.3 / 50.0 / 83.4 | 16.7 / 17.1 / 33.4 | 81 → 6 | 31 |
| rain | preview | 59.3 → 59.7 | 16.7 / 17.0 / 33.4 | 16.7 / 17.0 / 17.5 | 2 → 1 | 30 |
| rain | inspector | 55.2 → 60.0 | 16.7 / 33.3 / 33.4 | 16.7 / 16.9 / 17.1 | 14 → 0 | 30 |
| snow | preview | 59.7 → 60.0 | 16.7 / 16.9 / 17.2 | 16.7 / 17.0 / 17.3 | 1 → 0 | 30 |
| snow | inspector | 59.0 → 60.0 | 16.7 / 17.1 / 33.3 | 16.7 / 16.9 / 17.2 | 3 → 0 | 30 |
| valley | preview | 60.0 → 60.0 | 16.7 / 17.0 / 17.3 | 16.7 / 17.0 / 17.1 | 0 → 0 | 30 |
| valley | inspector | 60.0 → 60.0 | 16.7 / 17.0 / 17.2 | 16.7 / 17.0 / 17.3 | 0 → 0 | 30 |
| Maximum camera fog | preview | 60.0 → 60.0 | 16.7 / 17.0 / 17.2 | 16.7 / 17.1 / 17.3 | 0 → 0 | 30 |
| Maximum camera fog | inspector | 59.0 → 60.0 | 16.7 / 17.2 / 33.3 | 16.7 / 17.0 / 17.2 | 3 → 0 | 30 |
| Wildlife and wind | preview | 59.7 → 60.0 | 16.7 / 17.1 / 17.3 | 16.7 / 17.0 / 17.1 | 1 → 0 | 30 |
| Wildlife and wind | inspector | 59.7 → 60.0 | 16.7 / 17.1 / 17.7 | 16.7 / 17.0 / 17.3 | 1 → 0 | 30 |
| combined | preview | 56.9 → 56.9 | 16.7 / 33.2 / 33.4 | 16.7 / 17.3 / 50.0 | 9 → 9 | 31 |
| combined | inspector | 28.0 → 51.1 | 33.3 / 50.1 / 66.7 | 16.7 / 33.4 / 50.3 | 94 → 26 | 30 |
| journey | preview | 55.2 → 59.2 | 16.7 / 33.3 / 50.0 | 16.7 / 17.1 / 17.3 | 42 → 7 | 30 |
| journey | inspector | 34.8 → 52.1 | 33.3 / 50.0 / 50.6 | 16.7 / 33.4 / 34.0 | 222 → 70 | 29 |

## Development desktop

| Scenario | View | Callback FPS before → after | Frame intervals before | Frame intervals after | Missed slots before → after | Artwork FPS after |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| clear | preview | 60.0 → 60.0 | 16.7 / 17.1 / 17.4 | 16.7 / 17.1 / 17.4 | 0 → 0 | 60 |
| clear | inspector | 60.0 → 60.0 | 16.7 / 17.0 / 17.4 | 16.7 / 17.1 / 17.4 | 0 → 0 | 60 |
| lighting | preview | 60.0 → 60.0 | 16.7 / 17.1 / 17.3 | 16.7 / 16.8 / 17.3 | 0 → 0 | 60 |
| lighting | inspector | 60.0 → 60.0 | 16.7 / 17.0 / 17.3 | 16.7 / 17.1 / 17.3 | 0 → 0 | 60 |
| rain | preview | 60.0 → 60.0 | 16.7 / 17.1 / 17.4 | 16.7 / 17.1 / 17.4 | 0 → 0 | 60 |
| rain | inspector | 60.0 → 60.0 | 16.7 / 17.0 / 17.3 | 16.7 / 17.1 / 17.3 | 0 → 0 | 60 |
| snow | preview | 60.0 → 60.0 | 16.7 / 17.1 / 17.3 | 16.7 / 17.2 / 17.3 | 0 → 0 | 60 |
| snow | inspector | 60.0 → 60.0 | 16.7 / 17.1 / 17.2 | 16.7 / 17.1 / 17.3 | 0 → 0 | 60 |
| valley | preview | 60.0 → 60.0 | 16.7 / 17.2 / 17.4 | 16.7 / 17.2 / 17.4 | 0 → 0 | 60 |
| valley | inspector | 60.0 → 60.0 | 16.7 / 17.1 / 17.3 | 16.7 / 17.2 / 17.3 | 0 → 0 | 60 |
| Maximum camera fog | preview | 60.0 → 60.0 | 16.7 / 17.1 / 17.4 | 16.7 / 17.1 / 17.2 | 0 → 0 | 60 |
| Maximum camera fog | inspector | 60.0 → 60.0 | 16.7 / 16.8 / 17.3 | 16.7 / 17.1 / 17.3 | 0 → 0 | 60 |
| Wildlife and wind | preview | 60.0 → 60.0 | 16.7 / 17.1 / 17.5 | 16.7 / 17.1 / 17.3 | 0 → 0 | 60 |
| Wildlife and wind | inspector | 60.0 → 60.0 | 16.7 / 17.1 / 17.5 | 16.7 / 17.1 / 17.4 | 0 → 0 | 60 |
| combined | preview | 50.1 → 60.0 | 16.7 / 33.3 / 33.4 | 16.7 / 16.8 / 17.0 | 29 → 0 | 60 |
| combined | inspector | 44.3 → 59.0 | 16.7 / 33.4 / 50.0 | 16.7 / 16.8 / 33.4 | 46 → 3 | 59 |
| journey | preview | 59.2 → 59.7 | 16.7 / 17.0 / 33.2 | 16.7 / 16.8 / 17.1 | 7 → 3 | 60 |
| journey | inspector | 59.6 → 60.0 | 16.7 / 16.8 / 17.2 | 16.7 / 16.8 / 17.0 | 4 → 0 | 60 |

