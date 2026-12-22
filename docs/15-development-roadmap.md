# DailyPeak --- Development Roadmap

## Current implementation

Task 008A is preserved in the working tree and Task 008B adds its durable Ridge draft prerequisite; neither is accepted yet and the combined patch awaits one final review before a single commit. The opt-in browser smoke in `tests/player-browser.test.cjs` is not part of `npm test` and is not recorded as executed 008B evidence; earlier browser observations were operator manual QA, not a stored output matrix. Physical keyboard and native device checks remain Task 011. Task 009 waits for owner visual acceptance.

**Document:** `15-development-roadmap.md`\
**Version:** 2.0\
**Status:** Product specification; numerical targets and implementation choices provisional unless explicitly approved.\
**Index:** [README](README.md)

## Order and gates

1.  Brand/domain/trademark and competitor validation; not yet done.
2.  Curate the nine visual references; build the standalone Dynamic Atmosphere sandbox before final UI mockups. Approve terrain, lighting, weather, parallax, natural evolution and simulated gameplay reactions. Then design mobile overlays and validate keyboard layout.
3.  One-Mountain prototype: 2/2/1 mixed challenges, 15/60/45s, delayed reveal, Ridge matching, Rope, results, copy share. Integrate the approved sandbox environment and essential reactions. No accounts or social backend required.
4.  Editorial library and DailyPeak Studio minimum validation/scheduling; measure workload.
5.  Private beta 30--50 people over seven daily Mountains; fix typing, matching, difficulty and reliability.
6.  Public core release with verified buffer, local streak/stats, practice, sources, accessibility, basic achievements and share.
7.  Social release: crowd, Trap/Gift, percentiles, challenge links, ghost, creator mode, visual/native sharing, archive, expanded stats/reports.
8.  Community release: accounts/sync, leagues, Everest, submissions, cosmetics and historical challenges.

## Indicative schedule

The earlier eight-week estimate is superseded by an indicative 12-week plan: weeks 1--2 references, technical setup and sandbox; weeks 2--4 UI and vertical slice; weeks 4--8 core, environment and editorial tooling; weeks 9--12 beta, polish and launch preparation. Gates override dates; solo capacity and content throughput may extend the schedule. Prioritise challenge links and ghost after core share; crowd then creator mode. Living Mountain: sandbox first with continuous atmosphere, weather, parallax and simulated reactions; expand wildlife, reactive audio and rare events after the core experience is approved. Do not build full 3D engine.

## Launch gate

Core enjoyable, mobile reliable, matching tested, publication backup, privacy notice, basic analytics, correction path, 14-day minimum buffer and preferably 30 days before major promotion. No future feature required to prove core. Keep backlog separate from current sprint.

## Acceptance

Each milestone has working demo and relevant tests; no release solely because calendar elapsed. No implementation, brand clearance or user validation has been completed by this documentation.

## Related specifications

See the [documentation index](README.md) for owning documents and dependencies. Core gameplay owns scoring and timing; accessibility owns mode exceptions; roadmap owns release scope.

## Sandbox gate

Before integrating trivia, demonstrate a continuous scene with editable time, weather, elevation, palette, wind, seed and simulated input/correct/incorrect/qualification/Rope/climb/outcome events. Show at least three distinct curated journeys, smooth transitions, readable sample overlay, reduced-motion fallback and representative mobile profiling. Approve the look and feel before producing a larger asset library. See [19](19-dynamic-atmosphere-engine.md).

## V2 gameplay integration (normative)

V2 next gate: preserve existing Atmosphere Lab and camera work; verify grounded mountain and cinematic finale, then build isolated three-stage vertical slice with sample verified content, neutral drafts, delayed reveal and scoring. Integrate event adapter only after unit tests. Test mobile keyboard and physical-device performance. Then Studio, beta, launch; no rewrite of renderer or completed sandbox work. Existing implementation status based on supplied reports, not repository inspection.

Task 004 adds the Base Camp player route and a development-only three-stage fixture. The reusable run, timing, persistence and presentation boundaries are in place. Published content, final mode rules, full answer matching and scoring presentation are future milestones. See the [implementation notes](13-technical-architecture.md#task-004-implementation).

Task 007 completes the development fixture's Summit (Final Five) presentation: a self-contained ten-statement exercise with five true statements, neutral selection with deselection at the cap, manual lock only with one to five selections, and timeout committing the saved selection (including an empty one) exactly once. Locked entries reveal individually in submission order through user-controlled progression; qualification, net score, the full explained truth key and Continue are withheld until every selected entry has been presented (an empty timeout completes immediately), and a reload restarts that presentation from the immutable locked result without recommitting it. This is fixture functionality only: the production Base Camp route and exact normalized Recall matching are unchanged, while production Summit and results integration, final Ridge/Summit thresholds and penalties, later-stage timers, altitude, Rope caps, total scoring and rankings, accessibility variants, sourced content and Studio scheduling remain pending human decisions and later milestones.

Task 008 completes the development fixture's outcome-aware terminal recap. Every completed fixture run now shows exactly three ordered rows (Base Camp, Ridge, Summit) derived only from the immutable results already committed in the terminal run state (`game/run-summary.ts`), alongside the existing terminal outcome heading and authoritative earned altitude. Recorded rows carry their recorded pass/fail outcome, recorded timeout, existing non-null stage score and, for Ridge, banked Rope; stages never reached after a failure are labelled "Not reached", while untouched stages on an expired (abandoned) run are labelled "Unresolved" with no fabricated failure, submission or score. The recap is pure presentation: it reruns no validators or scoring, introduces no aggregate score, ranking or new altitude, is unavailable during active play, the delayed Summit reveal and unfinished traversal/cinematic presentation, and is reproduced identically when a completed journal is restored. End-to-end fixture regression coverage crosses both Base Camp choices with both Ridge choices through Summit success and covers early failures, stage timeouts, overall expiry and restored terminal runs, with the existing Base Camp, exact Recall matching, Summit selection, delayed reveal and persistence regressions unchanged. This remains fixture-only integration (fixture rules stay distinct from the production Base Camp route); production progression, results and spoiler-safe sharing still await the confirmed production rules and sourced content.

Task 008A's visual direction was approved by the owner on 2026-12-20 23:12 UTC: Direction B environmental minimalism with full-width primary actions carried over from Direction A, warm translucent parchment panels, serif headings, a distant entry view that moves into a close Base Camp scene, and Snowball unchanged. The combined 008A/008B candidate (task 001) preserves that direction and the Task 008 slice above, but neither combined acceptance nor the separate owner visual sign-off has been recorded yet; both remain outstanding until the final review is accepted and committed as one combined change.
