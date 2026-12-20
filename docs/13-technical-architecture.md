# DailyPeak --- Technical Architecture

**Document:** `13-technical-architecture.md`\
**Version:** 2.0\
**Status:** Product specification; numerical targets and implementation choices provisional unless explicitly approved.\
**Index:** [README](README.md)

## Proposed stack

Next.js, TypeScript, Tailwind CSS, Supabase, Vercel, GitHub, JSON content, optional PostHog analytics. SVG/CSS for scenery, Canvas 2D only if useful, Motion for transitions, Web Audio for sound. Stack is provisional; no implementation exists in this pack.

## Boundaries

Frontend handles state machine, matching, timer, scoring, Rope, rendering, local persistence, share and ghost display. Lightweight backend handles authoritative publication schedule, published puzzle delivery, result validation/deduplication, crowd aggregates, challenge storage, reports, corrections, optional accounts/leagues. Core play continues if social services fail. Future content private; never bundle unpublished answers. Current client-side answer key inspectable: casual integrity only; server-side validation later if needed.

## State and timing

Use absolute stage deadline, monotonic elapsed time while active, reconcile on visibility/reload; server schedule authoritative. Persist atomic attempt updates with puzzle/version and idempotency key. Resolve timeout and confirmation deterministically; no duplicate stage commits. Offline cached current puzzle can continue; queue result submission and retry idempotently. Do not serve stale daily as current. Bound overall attempt duration. Stop decorative rendering/audio when hidden, not timer.

## Security and privacy

Validate score ranges, unique answers, stage order, Rope cap, timeline monotonicity and impossible sequences. Rate limit, deduplicate, protect admin access and future content. Anonymous identity not strong anti-cheat; no invasive monitoring. Minimise data, no mandatory name/email/phone/location. Local storage preferences/history; disclose deletion risk. Optional sync later. Near-miss raw input restricted and retention-limited; privacy notice explains collection, purpose, retention. Opaque challenge IDs, optional display names, revocation proposed. Escape user content; no secrets in frontend.

## Reliability and performance

Fast initial load, lightweight assets, responsive input, target 60 FPS on capable devices, simplify on slower phones. No animation blocks input. Monitor publication, maintain backup, cache versioned assets, retry failed sync. Invalid challenge offers daily play. Analytics nonessential and privacy-aware.

## Acceptance

Test offline, refresh, clock change, midnight, duplicate requests, invalid results, hidden tab, low-power mobile, future content access, admin permissions and social outage. Final API contracts and deployment configuration require implementation design.

## Related specifications

See the [documentation index](README.md) for owning documents and dependencies. Core gameplay owns scoring and timing; accessibility owns mode exceptions; roadmap owns release scope.

## Atmosphere architecture (v1.1)

Separate pure seeded world generation, natural atmosphere timeline, gameplay reaction reducer, state compositor and renderer/audio adapters. The gameplay engine emits post-lock reveal events; environment never writes gameplay state. Use elapsed active presentation time, not frame count, for natural evolution; pause decorative time when hidden, while competitive deadlines continue. Persist or reconstruct the seed, scenario version, elapsed presentation time and elevation on resume; do not replay missed transient effects. Use bounded delta time for smoothing and deterministic event IDs for deduplication. Render via requestAnimationFrame with SVG/CSS or Canvas 2D selected by profiling; avoid per-frame UI framework state updates. Cap particles and resolution, support static fallback and reduced motion. Sandbox uses the same modules with simulated events and no backend dependency. See [19](19-dynamic-atmosphere-engine.md) for state contract and acceptance tests. Exact APIs remain provisional.

## V2 gameplay integration (normative)

V2: discriminated challenge types and pure stage reducers; draft/lock/resolve/reveal/transition separate. Resolve immutable result atomically at lock; renderer consumes idempotent reveal events, skip/reload cannot double score. No pre-lock validity-dependent UI/audio/environment. Validate option IDs, guess cap, canonical duplicates, net floors, pass thresholds, Ridge-only bank, /16 and ruleset version. Current client key inspectable; no claim of strong anti-cheat.

## Task 004 implementation

- [Daily content](../game/daily.ts) derives identity and the visual seed from the UTC date. The versioned schema has two Impossible choices, two Recall choices and one shared Final Five, with editorial validation for their distinct answer types. The player route serves Base Camp. The fictional question set is available only at the development fixture route.
- [Run engine](../game/run.ts) holds the mode, category, countdown, active draft, immutable locked result, visual request and terminal outcome. Rules and answer validation are injected. Deadlines are absolute, reconcile on focus and reload, and run independently of scenery. Ridge Rope comes from the locked result. The default numbers in the development fixture do not establish production scores or qualification.
- [Local journal](../game/storage.ts) stores accepted, timestamped actions by puzzle and content/rules version. Restoration replays the journal and reconciles deadlines instead of adding to a saved total. Incompatible records are retained and unavailable for play. The fixture URL can reopen an earlier UTC date. Official publication, cross-date discovery of an in-progress official run and access to previous published versions require the future content source. Where available, browser locks serialize writes across tabs on the same origin. Browser persistence provides casual session continuity only.
- [Scene adapter](../components/daily-mountain-scene.tsx) requests signed Recall motion and the existing final cinematic from committed outcomes. Visual acknowledgements carry the request ID, and cannot change the authoritative altitude. Cinematic altitude is independent and the Final Five fixture adds no earned metres. Existing bounded terrain preparation runs while the scene is idle, including during timed input, and yields during active traversal.

At Task 004, Base Camp production timing, altitude and progression were still provisional. The first-ascent frame-pacing issue remains open. Physical mobile performance and assistive-technology validation remain outstanding.

The proposed v2.1 rules advance Base Camp on correct or plausible-wrong answers, retain a ten-guess Ridge and net-five threshold, and keep altitude independent of qualification. Proposed stage maxima of 800 m, 6,000 m and 3,200 m total 10,000 m. Five true Summit selections at 640 m each are compatible with the existing selection cap and net qualification. Proposed standard/accessibility timers are 20/60/30 s and 40/120/60 s, with Ridge Rope caps of 15/30 s and attempt windows of 15/30 minutes beginning at the first timed challenge. These are proposals for later tasks. Task 004 fixtures still exercise v2.0-era values.

Task 005 adopts the confirmed Base Camp and overall-window parts of [Core Gameplay v2.1](02-core-gameplay.md). The player route uses a small sourced UTC rotation. One journal action atomically submits the selected option and commits the outcome. The visible question presentation starts both absolute deadlines, which are stored and checked against journal replay. Immediate submission leaves no unlocked selection to adjudicate at expiry. Overall expiry leaves established terminal outcomes intact. The successful Base Camp result hands off to the Ridge category state, where the interface stops pending Recall implementation.

Later-stage decisions still include how an alias duplicate affects the Recall cap without revealing correctness, whether Ridge and Summit losses respect the stage-entry floor, and whether untimed accessibility and the separate /16 score remain.
