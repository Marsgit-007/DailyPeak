# Main mountain and camera

Task 003D establishes the climbable mountain as one persistent scene object. The procedural ranges in Atmosphere Lab provide the surrounding country. Base Camp, Ridge and Summit frame elevations of the same hero mountain, and a separate full view previews the eventual completion reveal.

## World contract

- A mountain is generated from its archetype, seed and editor parameters in [main-mountain.ts](../environment/main-mountain.ts). The geometry carries a footprint, bounds, face paths, elevation bands, local objects, three named route anchors, intermediate points and scenic targets. Units are local world units with a horizontal axis and positive elevation. The SVG adapter negates elevation.
- The generator uses authored terrain strata and seeded perturbations. Four connected buttresses share those strata. Sparse accent strata, snow, hiking ledges and vegetation use the same coordinates. Separate RNG streams keep object placement independent of face detail and snow.
- [mountain-camera.ts](../environment/mountain-camera.ts) describes a camera by its target, screen anchor and uniform physical-pixel scale. It converts to the landscape SVG’s normalised coordinates at render time. Landscape and portrait presets use distinct composition offsets. Explicit editor pan and zoom can crop the intended landmarks.
- Camera presets reset editor pan and zoom to their authored values. Weather, lighting, scene seed and mountain geometry retain their identity through a camera change. The editor’s visibility switch provides the original surrounding-world view. Hide controls also suppresses the development guides.

## Rendering order

Distant clouds, wildlife, precipitation, mountain ranges and inter-range mist sit behind the mountain. The main mountain sits within the existing SVG, with a valley bank at its foot in the full framing. Nearer clouds, foreground banks, near wildlife and the nearest precipitation pass in front. The immersive fog canvas remains above the environmental viewport and beneath the inspector. Local vegetation reuses the ambient wind sampler and honours the existing vegetation and reduced-motion controls.

The mountain renderer caches world-space paths across camera changes. It changes a group transform for the camera and shares the existing frame callback for material colours. The camera culls local objects and snow artwork outside the frame while keeping them in the world model. Wide viewports use an isolated SVG paint layer for the mountain. Portrait views keep it directly in the scene SVG. The painter uses the composed solar and lunar positions and glow, ambient colour, haze, and the weather veil. Overlapping heavy precipitation can defer a mountain repaint until the material colours have changed by at least a few RGB levels. Scrubbing and editor changes paint immediately. Dynamic snowfall affects the lighting and existing particle layer. The authored snow cover and snowline are editor settings and represent persistent surface geography.

## Future camera sequence

The existing anchors and scenic targets give a future sequence positions to interpolate. The camera can eventually travel from Base Camp through Ridge and Summit, rise through clouds and pull back to the full composition within the same world. Stage transitions and any result reveal should be coordinated independently of timed play, following the UI specification.

## Documentation alignment

| Location | 003D interpretation |
| --- | --- |
| [Visual Identity](03-visual-identity.md) and [Living Mountain](04-living-mountain.md) describe themes from reusable layers. | The layered ranges remain scenery. The climbable mountain is a separate seeded world object. Theme palettes and atmosphere still combine independently with it. |
| [Dynamic Atmosphere §3, §5, §10](19-dynamic-atmosphere-engine.md) put terrain and elevation in the same broad world contract. | Persist the surrounding terrain configuration, main mountain configuration and camera target separately. The atmosphere consumes visibility/depth relationships and shares its light and wind with both geometry systems. |
| [UI/UX](05-ui-ux-design.md) and [Living Mountain](04-living-mountain.md) mention an ascent, climber, flag and results. | These are future gameplay and cinematic responsibilities. Task 003D delivers static camera targets and provisional safe-area guides. |
| [Roadmap](15-development-roadmap.md) and [Dynamic Atmosphere §12](19-dynamic-atmosphere-engine.md) describe a sandbox containing simulated gameplay reactions. | The 003D gate is creative approval of persistent geometry and camera framing. The existing weather sandbox stays available. Reactions and playable features belong to later gates. |
| [Technical Architecture](13-technical-architecture.md) describes the document pack as pre-implementation. | The Atmosphere Lab now implements the environmental subset with Next.js, TypeScript, SVG, and the 003C Canvas 2D buffers. The proposed backend and gameplay remain outside this task. |
| [Dynamic Atmosphere §2](19-dynamic-atmosphere-engine.md) lists all image names with `.webp`. | The nine originals are in [design/concept_art](../design/concept_art), with mixed JPEG, WebP and AVIF extensions. They were reviewed as references. |
