# Private content policy (D05)

Unpublished editorial drafts and future editions are private input. They must
never live inside this repository's client dependency graph.

## Where private input may live

- A private repository or an operator-controlled private directory **outside**
  this application repository, referenced only at editorial/CLI time (for
  example via a path argument to `scripts/validate-content.cjs`).
- Never under `public/`, never in a module imported by `app/` client code,
  never in `content/sample-editions.json` (synthetic, validation only), and
  never committed to a public repository: storing future content in a publicly
  accessible Git repository provides no privacy, regardless of file naming.

## How approved content reaches publication

1. Draft and validate offline (`node scripts/validate-content.cjs <private-file>`
   in report-only mode; drafts never confer eligibility).
2. Obtain explicit human editorial approval and record `approvedAt` /
   `approvedBy` (a non-sensitive editorial identifier — no contact details or
   credentials) on the edition.
3. Assign the UTC date and an immutable version, mark exactly one approved
   edition `current` per date, and place it in `content/published-editions.json`.
4. Corrections to an approved edition are new versions with renewed approval;
   the prior version record is never edited in place (the validator compares
   against a baseline manifest with `--baseline` and flags same-version edits).

## Server/client boundary

`game/published-content.ts` is server-only by construction: it reads the
manifest from disk with `node:fs` at lookup time and is never bundled into
client JavaScript. Client Components must not import it, the manifest, or any
draft input. Server-side deployment access to the manifest file is not public
client access: responses must expose only the eligible edition for the
requested UTC window (Prompt 004 owns route enforcement).

Reserve Mountains stay private and unscheduled until an operator explicitly
assigns one through this workflow; nothing substitutes them automatically.
Launch inventory (14 scheduled + 3 reserve) is created and verified in
Prompt 012, not here.
