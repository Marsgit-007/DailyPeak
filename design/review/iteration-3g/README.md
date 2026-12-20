# Kinetic ascent

In Atmosphere Lab, open **Kinetic Ascent**. Compare the Base Camp, Ridge and Summit shots at **1× (003F.1), 1.5×, 2× and 2.5×**. The close-camera default is 2×. Choose a Ridge Recall preset or enter up to ten outcomes using C for correct, I for incorrect and D for duplicate. Play, replay, reset to Ridge, or hide the controls for a clean preview.

The preview converts signed outcomes to configurable fractions of the Ridge-to-Summit span. A duplicate leaves the target alone. Negative net progress clamps to Ridge while the underlying balance carries forward. The movement controller also accepts a direct world-space target for future gameplay. Streaks change the movement speed. The perfect preview stops at Summit gameplay.

The existing camera clock advances the movement and publishes answer, momentum, speed, cloud and arrival cues for future audio work. The atmosphere reuses the existing projected clouds and fog. Reduced motion uses immediate elevation changes with sequential answer feedback. Optional metres use a fictional mountain height. The Lab simulates the post-lock reveal only.

Use `node design/review/iteration-3g/check.cjs` for movement and projection checks. [Production preview measurements](performance.json)

Peak vertical speed was 59 world units/s for one answer and 160 for ten in the standard preset. Callback p95 was about 17 ms in these short, partly cloudy samples. Portrait was Chromium emulation at DPR 3 with 4× CPU throttling. Physical phones and combined-weather performance were outside this spot check.
