# Main mountain and camera

Task 003D establishes the climbable mountain as one persistent scene object. The procedural ranges in Atmosphere Lab provide the surrounding country. Base Camp, Ridge and Summit frame elevations of the same hero mountain, and a separate full view previews the eventual completion reveal.

## Vertical traversal prototype

Task 003G.2 adds an optional **Vertical Traversal** mode in Atmosphere Lab. The continuous climb uses a rolling window of seeded cliff sections around a stable goat framing. Adjacent sections share rim samples. The nearby cliff, middle ridge and distant landscape scroll at different rates. Section paths are cached and reassigned to a fixed set of SVG slots. Movement shares the existing playback clock.

The [seven altitude zones](04-living-mountain.md#3-one-continuous-mountain) use animated altitude in fictional metres, independently of trivia stages and earned altitude. The scene uses the existing atmospheric light, weather and near-camera fog. Reduced motion presents successive earned positions with a steady goat and restrained fog. Prototype reward values are editable and do not establish gameplay rules.

The Lab’s **Cinematic Reveal** plays a simulated successful completion. A separate presentation-only traversal approaches the selected prototype altitude, then a lit foreground cloud masks the handoff to the complete mountain. Both renderers use the same environmental seed and keep one lighting clock, weather runtime and background. Snowball uses the approved rig on a fixed mountain ledge before the camera pulls back into the responsive wide composition. Playback, phase inspection, skipping and resetting leave the traversal’s earned altitude intact.

## Existing mountain world contract

- A mountain is generated from its archetype, seed and editor parameters in [main-mountain.ts](../environment/main-mountain.ts). The geometry carries a footprint, bounds, face paths, elevation bands, local objects, three named route anchors, intermediate points and scenic targets. Units are local world units with a horizontal axis and positive elevation. The SVG adapter negates elevation.
- The generator uses authored terrain strata and seeded perturbations. Four connected buttresses share those strata. Sparse accent strata, snow, hiking ledges and vegetation use the same coordinates. Separate RNG streams keep object placement independent of face detail and snow.
- [mountain-camera.ts](../environment/mountain-camera.ts) describes a camera by its target, screen anchor and uniform physical-pixel scale. It converts to the landscape SVG’s normalised coordinates at render time. Landscape and portrait presets use distinct composition offsets. Explicit editor pan and zoom can crop the intended landmarks.
- Camera presets reset editor pan and zoom to their authored values. Weather, lighting, scene seed and mountain geometry retain their identity through a camera change. The editor’s visibility switch provides the original surrounding-world view. Hide controls also suppresses the development guides.

## Rendering order

Distant clouds, wildlife, precipitation, mountain ranges and inter-range mist sit behind the mountain. The main mountain sits within the existing SVG, with a valley bank at its foot in the full framing. Nearer clouds, foreground banks, near wildlife and the nearest precipitation pass in front. The immersive fog canvas remains above the environmental viewport and beneath the inspector. Local vegetation reuses the ambient wind sampler and honours the existing vegetation and reduced-motion controls.

The mountain renderer caches world-space paths across camera changes. It changes a group transform for the camera and shares the existing frame callback for material colours. The camera culls local objects and snow artwork outside the frame while keeping them in the world model. Wide viewports use an isolated SVG paint layer for the mountain. Portrait views keep it directly in the scene SVG. The painter uses the composed solar and lunar positions and glow, ambient colour, haze, and the weather veil. Overlapping heavy precipitation can defer a mountain repaint until the material colours have changed by at least a few RGB levels. Scrubbing and editor changes paint immediately. Dynamic snowfall affects the lighting and existing particle layer. The authored snow cover and snowline are editor settings and represent persistent surface geography.

## Cinematic ascent

Task 003E adds an independent presentation controller for the two legs of the climb. Route points and the Ridge lookout guide a cubic horizontal path with strictly increasing world elevation. The renderer interpolates the responsive stage compositions and opens the view slightly between the gameplay anchors. The complete climb settles at the Summit gameplay composition. Full Mountain remains a static development view.

Playback uses elapsed visible time. Retargeting starts from the current position, pause retains progress, and visibility changes suspend the camera clock until the tab returns. The timeline and elevation controls scrub the same path. An inspector state channel updates at most about ten times per second during travel. The renderer writes SVG group transforms on animation frames while the mountain paths remain cached. Resizing reprojects the path at its current position.

Camera elevation moves near scenery farther down the screen than distant ranges. The celestial layer retains its own lighting orbit. The lower foreground fades as it drops away. When the camera crosses a weather-driven or curated bank, the existing illuminated fog lobes supply near-camera attenuation using the Canvas 2D buffer or SVG fallback. This spatial input leaves the underlying weather and lighting clocks independent.

The operating-system reduced-motion preference and the camera preview switch can settle directly at the requested anchor. Any future timed gameplay should start its next stage after the camera reaches its destination. [Task 003E review and measurements](../design/review/iteration-3e/README.md)

## Successful Summit reveal

Task 003F extends the same visible-time camera controller with a final leg. The reveal starts on the Summit projection, then overlaps a short recognition beat, a rise, a cloud passage, emergence, pullback and final settling. Preset duration and phase timing change the presentation independently of weather time. The final camera uses uniform scale and fits the world footprint in the default framing. Explicit final zoom and elevation adjustments are available for composition review.

The camera projects lower cloud bands from mountain-relative elevations. The existing fog renderer draws the near crossing and lower haze, while the existing cloud planes descend at different depths. The local sky can clear as the camera rises, and nearby precipitation becomes thinner. The original weather state, accumulated drift, light clock, mountain seed, route and terrain are retained.

The lit pennant and optional completed route are drawn in mountain space beneath the front clouds and near-camera fog. The development results safe area is placed over the settled composition. Reduced motion or skip settles directly into that composition while the ambient scene remains available. [Task 003F review and measurements](../design/review/iteration-3f/README.md)

## Connected foothills and valley

Task 003F.1 gives the painted mountain a continuous terrain surface. The original footprint still describes the climbing area and provides the surface clip for high-elevation detailing. The rendered ground joins the mountain rim at both toes, forms seeded foothills and a valley, then continues below the camera’s view. The Base Camp meadow is a local color change across the western foothill. A near ridge and a low valley fold establish additional depth.

The terrain uses the same world-space transform as the mountain and its landmarks throughout the ascent and reveal. The closest decorative ranges keep their existing parallax and lighting. Connected terrain uses colors sampled from those ranges as well as the local mountain materials. Lower terrain paths are cached with the mountain and culled when outside the camera’s view. Lower cloud banks drift across the terrain at projected world elevations. [Cause, comparisons and measurements](../design/review/iteration-3f-1/README.md)

## Documentation alignment

| Location | 003D interpretation |
| --- | --- |
| [Visual Identity](03-visual-identity.md) and [Living Mountain](04-living-mountain.md) describe themes from reusable layers. | The layered ranges remain scenery. The climbable mountain is a separate seeded world object. Theme palettes and atmosphere still combine independently with it. |
| [Dynamic Atmosphere §3, §5, §10](19-dynamic-atmosphere-engine.md) put terrain and elevation in the same broad world contract. | Persist the surrounding terrain configuration, main mountain configuration and camera target separately. The atmosphere consumes visibility/depth relationships and shares its light and wind with both geometry systems. |
| [UI/UX](05-ui-ux-design.md) and [Living Mountain](04-living-mountain.md) mention an ascent, climber, flag and results. | These are future gameplay and cinematic responsibilities. Task 003D delivers static camera targets and provisional safe-area guides. |
| [Roadmap](15-development-roadmap.md) and [Dynamic Atmosphere §12](19-dynamic-atmosphere-engine.md) describe a sandbox containing simulated gameplay reactions. | The 003D gate is creative approval of persistent geometry and camera framing. The existing weather sandbox stays available. Reactions and playable features belong to later gates. |
| [Technical Architecture](13-technical-architecture.md) describes the document pack as pre-implementation. | The Atmosphere Lab now implements the environmental subset with Next.js, TypeScript, SVG, and the 003C Canvas 2D buffers. The proposed backend and gameplay remain outside this task. |
| [Dynamic Atmosphere §2](19-dynamic-atmosphere-engine.md) lists all image names with `.webp`. | The nine originals are in [design/concept_art](../design/concept_art), with mixed JPEG, WebP and AVIF extensions. They were reviewed as references. |
