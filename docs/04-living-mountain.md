# DailyPeak --- The Living Mountain

**Document:** 04-living-mountain.md\
**Version:** 2.0\
**Status:** Approved creative direction; implementation parameters provisional\
**Related documents:** Visual Identity, Core Gameplay, UI/UX Design, Audio Design, Accessibility, Technical Architecture

## 1. Creative vision

The mountain is not a static background. It is a living environment that responds to the player's journey. Every answer takes you higher. Every climb tells a story.

DailyPeak combines the atmospheric landscapes and layered scenery of Alto's Odyssey with the geometric simplicity, considered composition and restrained palettes of Monument Valley. These are creative references, not assets to reproduce. DailyPeak must have its own original visual identity.

-   **Alpine Minimalism:** the visual design language.
-   **The Living Mountain:** the reactive environmental system.
-   **A Daily Ascent:** the emotional brand identity.
-   **Deduce. Recall. Judge. Conquer.:** the gameplay identity.

The experience should feel calm, premium, handcrafted and alive. The landscape provides emotion; the interface provides clarity. Movement should be intentional, organic and restrained, never noisy or distracting.

## 2. Visual foundations

Use geometric silhouettes, layered mountains, angular cliffs, soft atmospheric depth, generous negative space, subtle lighting and sparse architectural details. Avoid photorealism, generic quiz dashboards, excessive decoration and arcade-style effects.

  Colour              Hex
  ------------------- ---------
  Parchment           #F4F0E6
  Sage                #829B86
  Alpine green        #34574D
  Glacier blue        #74879E
  Twilight lavender   #A69BB7
  Sunrise coral       #D59A85
  Midnight            #24343F

These are the approved foundational palette. Daily environments may use coordinated variations. Text and controls must maintain accessible contrast regardless of environmental lighting. Fraunces and DM Sans are the proposed typography pairing; detailed typography belongs in the Visual Identity document.

## 3. One continuous mountain

The creative direction pairs illusion-based vertical traversal with the composed mountain reveal. A small placeholder goat provides scale beside the Base Camp tent and remains the player's visual reference during a climb. The scrolling terrain blends between altitude zones while keeping the current light and weather. The existing mountain artwork will take over during a future cloud passage.

Trivia stages and altitude zones are independent. Earned altitude comes from performance. The animated altitude approaches the earned value, and the zone follows the animated altitude. Several players can reach the same challenge at different heights.

| Fictional prototype altitude | Zone | Visual character |
| --- | --- | --- |
| 0–200 m | The Foothills | Tent, sage grass, flowers and butterflies |
| 200–1,000 m | The Wildwood | Pines, layered woodland slopes and drifting leaves |
| 1,000–2,500 m | The High Alps | Open cliffs, sparse meadows, waterfalls and raptors |
| 2,500–4,000 m | The Cloud Belt | Deep clouds, near fog and glimpses of distant slopes |
| 4,000–6,000 m | The Frozen Heights | Snow, ice, frozen falls and stronger wind |
| 6,000–8,000 m | Above the Clouds | Snowy slopes and broad cloud banks below the climber |
| 8,000–10,000 m | The Roof of the World | Deep skies, exposed ice and distant views |

The zone thresholds and metre values are fictional and configurable. The Lab's Impossible destinations of 0, 100 and 800 m, Recall changes of +600 and −300 m, and configurable Final Five climb are visual simulations. Production balancing, scoring and qualification are separate.

## 4. Ambient life

The world remains subtly active even without input:

-   Slow drifting clouds and rolling mist.
-   Gentle layered parallax.
-   Swaying grass and trees where appropriate.
-   Occasional distant birds or wildlife.
-   Sparse airborne particles, falling leaves or snow.
-   Slowly shifting light and shadows.
-   Gentle environmental sound.

Ambient events should occur at varied intervals rather than repeating conspicuously. They must never provide trivia hints or interfere with controls. The scene should remain beautiful when animation is disabled.

## 5. Reactive gameplay events

  ------------------------------------------------------------------------------------------------------------------------------------------------
  Event                           Environmental response                                      Interface/audio response
  ------------------------------- ----------------------------------------------------------- ----------------------------------------------------
  Idle                            Gentle ambient movement                                     Quiet ambience

  Input focused / typing begins   A subtle breeze                                             Optional soft tactile sound

  Continued typing                Small rhythmic particle movements                           No correctness-dependent feedback

  Correct answer revealed        Warm light, rising particles, progress along trail          Revealed guess fills; harmonious note

  Rapid correct answers           Blended light pulses and particle trails                    Notes form a short melody

  Incorrect answer revealed      Brief gust or passing disturbance                           Net penalty on reveal; muted tone

  Duplicate answer                Small ripple, no progress                                   Already found message

  Ambiguous answer                No success or failure effect                                Request more specific input

  Final net qualification            Clouds part; onward path illuminates                        Qualification message and uplifting chord

  Additional correct reveals          Increasing warmth and vibrancy                              Normal answer feedback

  Perfect stage result            Sunlight burst and occasional flock of birds                Perfect stage celebration

  Rope banked                     Glowing particles travel along rope toward next elevation   Actual banked seconds displayed; string-like sound

  Climb                           Smooth upward camera movement                               Stage transition

  Ten seconds remaining           Gradually stronger wind                                     Clear timer emphasis

  Final three seconds             Restrained rhythmic cues                                    Optional sound/haptic pulse

  Stage failed                    Climber rests; wind settles                                 Gentle unfinished musical phrase

  Summit passed                   Clouds part, sunlight emerges, flag unfurls                 Musical resolution and Peaked result

  Perfect Peak                    Rare enhanced light and particle celebration                Distinct achievement feedback
  ------------------------------------------------------------------------------------------------------------------------------------------------

Reactions are cosmetic only. Incorrect answers must not make subsequent questions harder, reduce time beyond normal elapsed time or obscure the interface. No violent shaking, aggressive red flashes or humiliating effects.

## 6. Input responsiveness and fairness

Typing effects depend only on input activity, never on whether an unfinished guess matches the answer key. Correctness-specific environmental reactions occur only during post-lock reveal. Ridge guess entry is neutral until lock and reveal, as governed by Answer Matching.

Animations must not block typing, confirmation, focus, scrolling or the Climb button. The timer, question, answer slots and input must remain readable. Rapid answers should blend or coalesce effects rather than queue long animations. Duplicate and ambiguous submissions must not advance the climber.

Stage transitions occur outside the next stage's competitive timer. A player may skip decorative celebrations without losing points or time. Environment state must never change gameplay rules, difficulty or scoring.

## 7. Environmental state system

Use a shared set of continuously blended variables rather than separate full-scene animations for every event:

-   Camera elevation and trail progress.
-   Wind strength and direction.
-   Cloud density and drift speed.
-   Sunlight intensity and colour temperature.
-   Particle activity and weather intensity.
-   Wildlife activity.
-   Musical intensity.

The scene combines the seeded daily atmosphere and its continuous natural evolution (see [19](19-dynamic-atmosphere-engine.md)), current elevation, persistent gameplay progress and temporary event reactions. Timer urgency is an independent overlay. Temporary reactions decay smoothly back to the appropriate baseline. Qualification and revealed progress persist until the next stage. Failure or success establishes the final scene.

The renderer should interpolate between states, clamp intensity to safe ranges and avoid stacking unlimited particles or sound effects. Terminal outcomes take precedence over transient reactions. The game logic emits events; the renderer consumes them and never determines scores or timing.

## 8. Daily visual variation

Every daily Mountain has a shared base environment generated from a stable puzzle-specific seed. Players on the same Mountain see the same underlying theme, while their actions create individual variations. Archived Mountains retain their original theme.

  --------------------------------------------------------------------------------------
  Theme              Atmosphere                     Example palette
  ------------------ ------------------------------ ------------------------------------
  Golden Dawn        Warm sunlight, gentle breeze   #E8D9B5, #E6B780, #829B86, #34574D

  Glacier Morning    Cold air, drifting snow        #E4E9ED, #B9CDD8, #74879E, #45536A

  Lavender Dusk      Soft twilight, distant birds   #E2C5C2, #A69BB7, #748096, #56647C

  Midnight Ascent    Stars, moonlight, quiet wind   #24343F, #394B65, #66758C, #D8D9E5

  Autumn Trail       Falling leaves, amber skies    #F0DFC2, #D59A85, #B88B65, #626D57

  Above the Mist     Rolling fog, muted scenery     #E5E7DF, #C5CDC4, #9EAEA8, #657F79
  --------------------------------------------------------------------------------------

Build themes from reusable mountain layers, sky treatments, vegetation, clouds, weather and decorative assets. Use curated combinations rather than unrestricted random generation. No new illustration should be required every day. Theme variations must not affect competitive difficulty or readability.

## 9. Performance storytelling

The environment reflects the journey without judging the player harshly. A successful climb may finish in open skies and warm light; a difficult climb may finish at a quiet resting point with soft mist. Both outcomes must remain beautiful. A failed player should feel invited to return tomorrow.

A results scene can preserve the achieved elevation, chosen trail and outcome. It may eventually be used as the backdrop of a visual share card, provided it reveals no answer text or guessed ranking positions.

## 10. Reactive audio

Audio should feel integrated into the landscape rather than resemble generic quiz effects. Use gentle wind, sparse natural ambience, soft wooden or stone-like input sounds, harmonious correct-answer notes, muted incorrect-answer tones, an uplifting qualification chord, string tension and release for Rope banking, evolving ambience during ascent, restrained final-second pulses and a musical resolution at the Summit.

Correct-answer notes should harmonise with the current soundtrack. Rapid answers should form pleasing sequences without excessive volume or overlapping noise. Failure uses a gentle unresolved phrase rather than a harsh buzzer.

Provide independent music, ambience and interaction-effect controls. Audio must be optional, respect browser autoplay restrictions and never be the only source of important feedback. Detailed composition and asset requirements belong in the Audio Design document.

## 11. Animation timing

The following are proposed starting values, not validated performance requirements.

  Animation                Duration
  ------------------------ ---------------
  Typing response          80--150 ms
  Correct answer reveal    200--350 ms
  Incorrect disturbance    200--400 ms
  Environmental reaction   500--1,500 ms
  Qualification            600--1,000 ms
  Rope banking             500--800 ms
  Camera ascent            800--1,200 ms
  Summit celebration       2--3 seconds
  Ambient movement         Continuous

Use smooth easing and natural decay. Decorative effects may overlap, but must never delay input or consume the next stage's competitive time.

## 12. Accessibility and player preferences

-   Respect the operating system's reduced-motion preference and provide an explicit in-game setting.
-   Reduced motion removes parallax, camera travel, animated particles and dramatic movement; use static scenes or restrained transitions instead.
-   Offer an environmental effects setting such as Full, Subtle or Off.
-   Preserve clear text, numeric scores, timer and explicit feedback in every mode.
-   Do not communicate correctness, qualification or urgency solely through colour, sound or movement.
-   Avoid flashing, strong flicker and disruptive camera shake.
-   Ensure screen readers are not flooded with decorative environmental announcements.
-   Keep decorative scenery outside the keyboard focus order.
-   All environmental settings are cosmetic and do not affect competitive eligibility.

## 13. Technical direction

Avoid a full 3D engine initially. A lightweight layered 2D renderer is sufficient for the intended art direction.

  ---------------------------------------------------------------------------------
  Technology                     Proposed use
  ------------------------------ --------------------------------------------------
  SVG                            Geometric landscape and reusable assets

  CSS animations and variables   Ambient movement, palette and simple transitions

  Canvas 2D                      Optional particles, weather and wildlife

  Motion or equivalent           Camera and interface transitions where needed

  Web Audio API                  Reactive sound and musical layers

  Seeded procedural generation   Stable daily theme selection
  ---------------------------------------------------------------------------------

Keep gameplay state separate from environmental rendering. Use efficient transforms and opacity changes where possible. Target smooth 60 FPS on capable devices, with adaptive effect quality on slower devices. Cap particle counts and rendering resolution. Avoid unnecessary dependencies and continuous expensive layout calculations.

Suspend decorative rendering and audio when the browser tab is hidden; the competitive timer continues according to its original deadline. On return, reconstruct the scene from authoritative gameplay state rather than replaying missed effects. Rendering failures must degrade gracefully to a static landscape without breaking gameplay.

## 14. Implementation phases

### Phase 1 --- Essential living environment

-   Standalone atmosphere sandbox approved first; original reusable terrain layers and continuous elevation.
-   Ambient clouds and subtle parallax.
-   Typing, correct, incorrect and qualification reactions.
-   Trail progress and upward stage transitions.
-   Rope, timer urgency, failure and Summit reactions.
-   Reduced-motion support and static fallback.

### Phase 2 --- Richer atmosphere

-   Expand the seeded daily journeys and curated palettes established in the sandbox.
-   Weather, wildlife and more varied ambient movement.
-   Reactive audio layers and harmonious answer sequences.
-   Adaptive rendering quality and enhanced celebrations.

### Phase 3 --- Extended presentation

-   Personalised results landscapes and visual share-card integration.
-   Creator-friendly environmental presentation.
-   Additional themes, special-event scenery and rare cosmetic celebrations.

The initial release should prioritise responsive input and a coherent visual experience over the number of effects.

## 15. Acceptance criteria

-   The landscape feels alive before the first answer is entered.
-   Typing, correct answers, incorrect answers and qualification produce distinct, restrained reactions.
-   Typing effects do not disclose answer validity before post-lock reveal.
-   Every correct reveal advances visible progress exactly once; wrong reveals slip, with final position derived from net score.
-   Duplicates do not advance progress; incorrect or unresolved guesses incur the defined net penalty on reveal.
-   The three elevations feel like parts of the same world.
-   Rope banking reflects the actual amount awarded by gameplay logic.
-   Rapid submissions remain responsive and do not accumulate blocking animations.
-   Decorative transitions never consume the next stage's competitive time.
-   The timer and answer interface remain readable with the mobile keyboard open.
-   Daily themes are consistent across players and archive replays.
-   Success and failure both produce aesthetically pleasing scenes.
-   Reduced-motion, muted audio and static fallback modes preserve all essential gameplay feedback.
-   Background-tab rendering pauses without pausing competitive time.
-   Mobile performance is tested on representative low- and mid-range devices.

## 16. Final design principle

The Living Mountain is an emotional feedback system, not an additional game mechanic. It must make DailyPeak feel like a handcrafted indie game while protecting the speed, clarity and fairness of the trivia experience.

**The environment should feel alive, not hyperactive. Every movement should have a purpose.**

## Integration contract (v1.1)

Document 19 owns natural evolution, terrain, weather and celestial scheduling; this document owns gameplay feedback. Compose temporary wind, light and particle impulses over the current natural baseline, not a saved starting palette. On decay return to the evolving baseline. Correctness effects only follow post-lock reveal events. Terminal success or failure settles the reaction layer without abruptly resetting the sky. Natural weather is never a punishment; incorrect answers only produce a brief local disturbance. A flag or progress marker is optional and must not dominate the landscape. The sandbox must simulate all event types before integration. Core Gameplay v2.0 governs competitive rules.

## V2 gameplay integration (normative)

V2 reaction contract supersedes older event examples: neutral typing/selection/add/remove/lock; reveal correct ascends, wrong slips, duplicate neutral; Base impossible terminal, plausible wrong neutral advance under proposed rules; qualification only after final net. Ridge bank only. Keep one grounded main mountain in world coordinates, camera climbs Base → Ridge → Summit; successful finale rises above clouds and pulls back, failure rests at achieved height. Near-camera fog can sweep across artwork but never UI. Natural weather evolves independently and never indicates validity. Reveal animations skippable, score committed once before animation; no false victory before final net.
