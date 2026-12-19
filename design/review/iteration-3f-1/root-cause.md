# Why the mountain looked detached in Task 003F

The Alpine renderer painted the mountain inside a closed footprint. After descending to the toes, the footprint doubled back along a rounded heel as far as −16.1% of mountain height. The rock, snow, meadow and apron were clipped to this same edge. The other archetypes closed their rock faces against a similar heel. The low camera cropped these closures during play. The reveal framed the complete footprint and exposed them.

The Alpine meadow reinforced the edge. Its single face ran across both slopes and was cut off by the footprint, leaving a conspicuous band at the point where a lower slope should continue into a valley.

The foreground repair in 003F reused a background ridge path as a separate screen-space shape. It faded in during the pullback and followed the projected valley height vertically. Its horizontal position and scale remained independent of the mountain. The static Full Mountain preview used a similar overlay. Both were drawn in front of the mountain, but the ridge crest crossed only some parts of the heel. It could not meet the toes consistently as the camera moved.

The Summit, route, and camera share consistent world coordinates. Atmospheric layers exposed the problem in some conditions and softened it in others. The disconnected geometry and the separate camera transforms at the contact point caused the floating appearance.

The clear-weather desktop baseline shows the left and right ends of the heel extending beyond the decorative ridge. The portrait baseline shows the meadow tracing the same closed edge. [Desktop evidence](before-desktop-clear.png) · [Portrait evidence](before-portrait-clear.png)
