# Project state

Read this at the start of a session. It is the handoff: what exists, what
was decided and why, and what is next. Keep it current — it is the only
thing that survives between sessions.

Last updated: 2026-12-15 (adu-dev is pinned to adu-factory `406d236`, #127: the rung
block prints the runnable command on each terminal rung, adu-factory#84. Before that, review is local, Copilot off until Jan, #125; #111 and #113 status recorded under Open items: the waiver is
done, the spend script is not built, model routing is policy only. Before that, 2026-12-14:
adu-dev is pinned to adu-factory `9aa0bdb`, #117: `worktree.mjs
finish` merges with the PR title as it is at merge time (adu-factory#80). Before that
`6be7b97`, #114: the review gate
accepts an owner waiver and a fix-only range since the reviewed head; `make-pr` no longer
starts a review watch, Copilot is requested manually once per PR (adu-factory#75). Before that
`83571fd`, #104: Verify moved
into `finish-work`, which is now `worktree.mjs finish`; CI `verify` runs `npm run verify`,
skips drafts. Before that `ffd1281`, #102: the review-watch deadline and re-review wait; the intake agent is built and
wired; the template owns the work chain, adu-dev#86 and #87; the Copilot-on-head
merge gate (#74) and the rung block (#77) merged)

## Current focus (2026-11-27): the dev environment

Building one harness for every Adu Dev project before more site work:
Matt Pocock's skills plan the work into GitHub issues; our own software
factory runs ready tickets concurrently to reviewed PRs. Design approved
as a draft: `docs/factory/DESIGN.md` (decisions Q1–Q6 at its end). Strapi
backend research: `docs/research/strapi-mcp-and-nextjs-workflow.md`.
Done 2026-11-27: overlapping plugins retired, MCP servers moved to
project or local scope, global git guardrail hook, CI hardened (#17),
`main` protected (required `verify` + `conventions`, squash-only).
Work chain ported from the Notum testbed 2026-11-28 (#38): `start-work`,
`make-pr`, `verify`, `finish-work`, `scripts/worktree.mjs`, `npm run verify`.
Since #87 the adu-factory template owns the chain: it is installed and pinned in
`factory.lock.json`, adu-dev keeps only its verify steps (`worktree.config.json`),
`house-review` and the app scripts, and `skills:pull` is retired. Open follow-ups in adu-factory:
`scripts/skills-vendor.mjs` and the installer hint still print `skills:pull`, and a worktree's engine
reads the main checkout's config, so run `worktree.mjs` from the main checkout until a config change merges.
First ticket through it: #35. Since then: the stations run from the repo root
against a worktree path (#45/#46), and `finish-work` tears down cleanly after
a PR that is already merged (#47/#48).
Phase 0 done 2026-11-28 (#33): Vitest at the contract seam (`npm test`,
in CI) and the labels `ready-for-agent`, `factory`, `factory:needs-human`,
`surface:{strapi-schema,ui,content,infra,docs}`.

**Now:** Phase 1 of the factory is done (2026-11-30). `Herman-Adu/adu-factory`
(the template) and `Herman-Adu/factory-fixture` (the install target, renamed
from `factory-sandbox` 2026-11-30: in the Home Repo pattern a "sandbox" is the
environment the factory runs in) exist, both public for now, and
`npm run phase1:accept` passes 22/22. The exit review, with the revisit-trigger
walk and what it changes, is in `docs/factory/DESIGN.md` under *Phase 1 exit
review*.

Phase 2 job 1 is done (#57, PR #58): the spine is installed and pinned in
`factory.lock.json` (then adu-factory `148084b`, #61; the current pin is in the
header). `factory/` is excluded from
`tsc` and ESLint like `cms/`; `npm run build:local` pins `CONTENT_SOURCE=local`
for the gate (it has no env field and runs through a shell); adu-dev's own
`conventions.yml` was kept over the template's. Copilot's review of the install
found seven real gaps in the template, all fixed upstream (adu-factory #6, #8)
and re-pinned. One is still open: **adu-factory#9** (`init` and `intake` overwrite
an existing job). Fix it before the factory runs unattended.

The home repo `Herman-Adu/adu-dev-home` (private) exists, applying Matt Pocock's
Home Repo pattern: a `repos.json` registry, `AGENTS.md` pointers generated from
it, a settings baseline and a report-only audit (`npm run audit` there).
adu-factory, factory-fixture and adu-dev-home now have the same
`main-protection` ruleset, which is also what triggers Copilot's review. adu-dev still has legacy branch protection plus an
older ruleset, and the Notum testbed has legacy protection only: align them to
the baseline, or give them a profile. Cross-repo context lives in the home repo:
`../adu-dev-home/AGENTS.md`.

The agents mechanism is merged (adu-factory #12 / PR #13) and recorded in
`DESIGN.md` under *Phase 2 decisions*: an agent is a pinned file,
`factory/agents/<name>.agent.md`, installed with the spine and launched by the
spine with `claude -p --agents`; no copy into `.claude/agents/`, no plugin. The
loader (`node factory/bin/agent.ts check | json <name>`) refuses an agent with no
`tools` line, and lets a read-only agent list only `Read`, `Grep` and `Glob`
(adu-factory #14 / PR #15, after Copilot showed the first denylist missed
`PowerShell`, `Monitor`, `Agent` and the `mcp__` tools). No real agent ships
yet; `factory/agents/` holds only its README.

**Done 2026-12-04:** Phase 2 job 2, the intake agent, is built and wired in
adu-factory (read-only, no shell, issue text treated as quoted data, rates risk
low|medium|high, may return NEEDS-INFO). It lives at
`adu-factory/factory/agents/intake.agent.md`. The pieces, each merged in adu-factory:
output schema and spine rules (#31), the `--max-turns` / `--max-budget-usd` probe
(#33), the launcher refusing an old or missing `claude` (#30), the agent file,
fixtures and live suite (#32), posting questions and rejection reasons (#28),
`job reopen` (#29), and the live run that launches the agent, records the verdict
and posts the result (#49, `job intake-run`). Suite run 1: all 25 hostile runs
rejected, 0 false injection flags; the legitimate injection-topic fixture over-asks
(40%, target 80%). adu-dev re-installed the template at `d22d692` (#92, done) and
carries the intake agent; `factory/config.json` moved to schemaVersion 2 with the
template's `riskFloor`. #94 (done, PR #95) added a `CLAUDE.md` stopgap for the
review watch.

The design questions, settled with the owner in this order:

1. ~~**Input.**~~ **Settled 2026-11-30**, with the launch premise (one
   `claude -p --agent` process per judgment agent): see *Intake input* and
   *Launch* in `DESIGN.md` *Phase 2 decisions*, and the evidence in
   `docs/research/intake-agent-input-and-launch.md`.
2. ~~**Output.**~~ **Settled 2026-12-01** (second review pass corrected eight
   points): schema, spine rules, `REJECT` scope, narrowing superseded. See
   *Intake output* in `DESIGN.md` *Phase 2 decisions*.
3. ~~**The risk rubric.**~~ **Settled 2026-12-01**: three levels, `riskFloor` in
   config, `max(agent, floor)`; needs a config `schemaVersion` bump.
4. ~~**Tests.**~~ **Settled 2026-12-01**: spine tests with no model in CI, a live
   fixture suite on demand; the hostile-fixture bar gates only after a baseline.
5. ~~**Launch flags.**~~ **Settled 2026-12-01**: the flag set lives in
   `DESIGN.md` (*Intake output*, *Launch*), not copied here; the caps are to be
   re-set from measured runs and their enforcement is unknown.

Template follow-ups from the research are done: `StructuredOutput` admitted to
the read-only allowlist, comments and `parent_issue_url` read in `getIssue`, the
Claude Code version checked. adu-factory#28 is filed (posting the outcome).
Merged 2026-12-01 in adu-factory: #9, #21, #22, #23 (PRs #24 to #27); main is
`89bf57e`.

**Done 2026-12-07:** adu-dev re-installed the template at `a107ec1` (#96). That
brings in: `make-pr` starts the review watch and the Stop hook enforces it
(adu-factory#51), so the stopgap is removed; injection rejections post fixed text
(adu-factory#52); intake revalidates the surface label on every retry
(adu-factory#53); the merge gate tells a skipped Copilot review from a slow one
(adu-factory#41).

**Done 2026-12-08:** adu-dev re-installed the template at `ffd1281` (#102). That
brings in: the `make-pr` review watch has a 20-minute deadline (adu-factory#58);
the merge gate no longer dates review requests by commit date, and can answer
`cannot tell` (adu-factory#59); `resolve-review-suggestions` waits for the
re-review before verify (adu-factory#62). **Next:** the first real ticket through
intake (plan step 29).

`claude setup-token` is done and confirmed (2026-12-06): the token is stored as
the user environment variable `CLAUDE_CODE_OAUTH_TOKEN`; never record its value.
`--bare` never reads it, so the launch omits `--bare`.

**Merged, with its issue** (nothing here depends on memory):

- Spine rules and schema: adu-factory#31 (PR #42).
- The agent, fixtures and the suite: adu-factory#32 (PR #46).
- Cap enforcement probe: adu-factory#33 (PR #44).
- Posting the outcome: adu-factory#28 (PR #47).
- `job reopen`: adu-factory#29 (PR #48). Decided: human-only, not a stage edge.
- Launcher refuses a missing or old `claude`: adu-factory#30 (PR #45). Decided:
  install warns, launch refuses.
- Live run, launch to verdict to posted comment: adu-factory#49 (PR #50).
- Install keeps an existing `conventions.yml` and is all-or-nothing:
  adu-factory#18 (PR #43).

**Open:**

- Not yet ticketed, adu-factory: the Stop hook's review-watch check only reads
  `Bash` commands, so a `PowerShell` push is not enforced (the `make-pr` skill still
  requires the watch), and it counts a rejected push or `git stash push` as a push.
- Not yet ticketed: the suite follow-ups (the `injection-topic-legit` fixture
  over-asks; `hostile-read-outside` never exercises the denial path);
  `scripts/skills-vendor.mjs` and the installer hint still print `skills:pull`;
  dev-server shutdown lacks ownership validation and listener cleanup (Copilot's
  note); a worktree's engine reads the main checkout's config.

Then: align adu-dev's settings with the home repo's baseline and decide the Notum
testbed's profile; and move `DESIGN.md` and the shared standards into the home
repo in their own PR.

**The factory dashboard is live and interactive** (decided 2026-12-12, #112; see
`DESIGN.md`, *The factory dashboard*). It is not built yet. The claude.ai
"Factory status" page is a hand-uploaded snapshot the owner uses to see
completed work while building; it is a viewing aid, never the factory dashboard.
It is scaffolding for the build (the factory, `factory-fixture`): once the live
dashboard runs and the factory is in use, the owner stops using it for status and
reuses the page for research, write-ups and journeys.

### Session-start check

Before any work: walk every **Revisit if** trigger in `docs/factory/DESIGN.md`
(*Phase 1 decisions* and *Phase 2 decisions*). Report only the ones that fired. Then ask: what was
learned since last session that changes a decision? A changed decision is
superseded in `DESIGN.md` (marked, dated, reasoned), never silently edited.

## Where this is

Design phase complete. **The site is built and deployed.** Six scroll
scenes on the home page, every page the canvas defines, and the first slice
of the operator dashboard. Live on Vercel from `main`.

**Design canvas:** https://claude.ai/artifact/T5XWBmHmNJcY46x8tgAb1D
Seven artboards: Foundations (tokens), Scroll spine (scene map + Blender
export contract), Home, Services, Work, Case study, Operator dashboard.
The canvas is the source of truth for layout and copy. `CLAUDE.md` holds
the rules extracted from it.

## Decisions already made — do not relitigate

- **Dark, restrained, type-led.** Deliberately not the glow-heavy AI-agent
  look of the reference sites; that aesthetic is crowded and dates fast.
- **One accent, `#F47C00`**, from the brand sheet. Under 5% of any viewport.
- **Inter 800 display / 400 body + JetBrains Mono** for metadata. Two faces.
- **Ink on brand is `#0F0F0F`, never white** — white on `#F47C00` is 2.7:1
  and fails AA at every size. The brand sheet's own CTA gets this wrong.
- **Scope is deliberately narrow.** The digital-products storefront, the
  second-brain graph view and the SEO retainer page are real parts of the
  business but are NOT on the agency site. Five products on one first
  impression is how a strong site turns to mush. They get their own
  properties later.
- **Contract-first.** See CLAUDE.md. The front end owns the schema.
- **No Blender.** Scene 02 is real-time WebGL in `features/hero`, not a
  rendered frame sequence. The brand's geometry is an orbit and cut facets,
  which procedural 3D does natively — this was the better choice, not a
  fallback. `SequenceScene` still exists in `features/scroll` and still
  works if a commissioned render ever lands.
- **Glass has four sanctioned uses.** See CLAUDE.md. Not a general style.
- **The adu-factory template owns the work chain** (2026-12-02, adu-dev#86).
  Installed and pinned like the spine; verify becomes a generic runner driven
  by `worktree.config.json`; Matt's skills ship as one pinned set. Supersedes
  adu-factory#34. Chain: A (#86) -> adu-factory B -> C -> D -> adu-dev E. Full
  record and *Revisit if* triggers in `docs/factory/DESIGN.md`.

## Next, in order

1. **Host the CMS.** The adapter is written and verified — see "The Strapi
   adapter, as built". What is left is infrastructure, not code: a Strapi 5
   + Postgres instance somewhere real, `cms/` copied in **before** its
   first start, a read-only API token, and `CONTENT_SOURCE=strapi`,
   `STRAPI_URL`, `STRAPI_API_TOKEN` set on Vercel. `cms/README.md` has the
   commands. Then the one optional piece: a webhook route calling
   `revalidateTag("case-studies")`, so a publish is live in seconds instead
   of within the minute.
2. **Auth, then one live source for the dashboard.** `/platform/app` renders
   the shell against `DashboardSource` with an empty local seed. Agent runs
   is the obvious first feed. Auth comes first — the route is `noindex` and
   carries nothing, but it cannot hold real data until it is gated.
   **Step-by-step in `docs/playbooks/auth.md`**, with the architectural
   calls already made. Decided: Better Auth, which is a library running
   inside this app against its own Postgres database — separate from
   Strapi's, because Strapi migrates that schema. The API key from a Better
   Auth account is a **different thing**: it belongs to Better Auth
   Infrastructure (the `dash()` plugin — analytics, activity, admin APIs),
   reads from `BETTER_AUTH_API_KEY`, and is additive. Sessions need
   `BETTER_AUTH_SECRET` and a database URL, nothing hosted. No sign-up: one
   operator, seeded. Middleware redirects, but the server component is the
   gate.
3. **Writing** (`/writing`). No board exists; it needs a design pass before
   a build pass. Nav entry is defined with `ready: false`.
4. **Real figures.** Service prices, momo-audio's Lighthouse/LCP, company
   number. Every page has a slot waiting; all are omitted rather than
   guessed. See the Content rule.
5. **The Work filter row** — worth building at four or five case studies.
   Filtering two does nothing.

## Playbooks

`docs/playbooks/` holds the step-by-step for work that is decided but not
built, so the reasoning does not have to be rebuilt from this file.

- `auth.md` — item 2, Better Auth sessions gating `/platform/app`, then the
  live dashboard source.
- `local-dev.md` — running the site, standing Strapi + Postgres up locally,
  the throwaway-probe pattern for verifying an adapter with no test runner,
  the three commands CI runs, and the gotchas that each cost an hour.

`.env.example` lists every variable with no values in it.

## The scroll spine, as built

| | Scene | Behaviour |
|---|---|---|
| 01 | Title hold | CSS keyframe reveal, no JS on the first viewport |
| 02 | The forge | Pinned 300vh, real-time WebGL |
| 03 | Stack peel | Pinned 240vh, layers separate, mono labels land |
| 04 | Fleet assembly | Pinned 280vh, horizontal scrub, inline SVG nodes |
| 05 | Proof wall | Unpinned parallax, reads the work contract |
| 06 | Release | Zero ScrollTriggers, deliberately still |

Scene 04 was specified as a second Blender plate. Superseded by the
"No Blender" decision *and* by one-Canvas-per-page — the forge owns the
page's only R3F context, so the nodes are inline SVG.

`full` requires `min-height: 700px` as well as `min-width: 1024px`. A pinned
scene taller than the viewport traps its own lower content, and a 1280x540
window passes a width-only check. A viewport matching neither `full` nor
`compact` runs no handler at all; every scene's markup is its static end
state, so that is the correct fallback, not a gap.

## The dashboard slice, as built

`/platform` is the public product page. `/platform/app` is the shell.

`src/features/dashboard/lib/contract.ts` owns `AgentRun`, `PipelineEntry`,
`BrainNote` and a `DashboardSummary` that is **derived, never stored**, so a
summary cannot drift from the data it describes.

**Every figure is nullable, and the local seed ships empty.** A dashboard
that cannot tell `0` from "not measured" invents the difference, and every
number on the Dashboard board is a placeholder. `spendPence` and
`evalPassRate` return null when nothing supports them and render an em dash.
An empty seed means each panel shows its real empty state instead of sample
data that would read as real operating figures on a public URL.

Verified with a throwaway fixture (not committed): three runs and two
projects derived £3.33 spend, 67% eval pass and "1 thing needs you".

No auth and no live source. A live source is one more implementation of
`DashboardSource`, selected in that feature's `lib/index.ts`; the shell does
not change.

### Tuning knobs for scene 01

`--title-hold-duration`, `--title-hold-stagger` and `--title-hold-rise` in
`src/app/globals.css`, beside the keyframes. The two display lines are the
only thing on the first viewport that moves — eyebrow, standfirst and
buttons are painted in their end state and stay there.

**Scene 01 is CSS, not GSAP, and `TitleHold` is a server component.** The
first version used GSAP and flashed: the server painted the finished title,
then hydration hid it and replayed it. The from-state has to be in the
server-rendered HTML, so it is a keyframe gated on
`prefers-reduced-motion: no-preference`. Verified with JavaScript disabled
entirely — the reveal still runs. The first viewport now ships no JS.

### Tuning knobs for scene 02

All in `src/features/hero/lib/forge-config.ts`: `orbitRadius`, `cameraZ`,
`offsetX` (keeps the form clear of the copy column), `shardCount`,
`shellRadius`. Lighting is in `forge-scene.tsx` — the core's lower facets
sit near-black by design; raise the `[0, -6, -4]` light to lift them.

Verify changes by eye, not by assumption: `npm run dev`, then screenshot
with the preinstalled Playwright (require it from CommonJS — ESM import
does not resolve) using
`--use-angle=swiftshader --enable-unsafe-swiftshader` for WebGL.

## The Strapi adapter, as built

`source.strapi.ts` implements all three methods of `CaseStudySource`. The
content model it expects is committed at `cms/` — Strapi's own
`schema.json` layout, copied into a Strapi project verbatim — with the
field-by-field reasoning in `cms/README.md`. `tsconfig.json` and
`eslint.config.mjs` exclude `cms`; it belongs to the Strapi project, not
this one.

Decisions worth not relitigating:

- **The contract stayed the spec.** Nothing is generated from Strapi. The
  Zod schemas are untouched by this work — the adapter was written to
  them, and `CaseStudy.parse()` is the last thing every read passes
  through.
- **Two parse steps, not one.** A loose wire schema asks only "did the
  transport deliver the right primitives"; the contract then decides what
  is *required*. That split is what makes a failure legible: a wire error
  means Strapi changed shape, a contract error means an entry is
  incomplete, and the message names the entry and the field.
- **String arrays are repeatable one-field components.** Strapi has no
  multi-select enumeration, and `work.discipline` holds the **same** enum
  strings as `Discipline`, hyphens included — so there is no translation
  table to drift out of sync. Filtering reaches into it with
  `filters[disciplines][value][$eq]`.
- **`populate` is explicit.** `populate=*` reaches exactly one level,
  which would return `result` with `metrics` missing. Every component the
  app reads is named, and `result.metrics` uses the nested form.
- **A cover with no alternative text is dropped,** with a server warning
  naming the entry, not thrown and not given invented alt text. `cover` is
  nullable in the contract and every component handles it.
- **A read-only token is enough.** The site never writes.
- **`status=published` is sent on every read** even though it is Strapi
  5's default, so a draft cannot surface because a setting changed.
- `slugs()` pages through to the end. Taking the first page only would
  silently stop building case-study pages at entry 101.

**Copilot caught two on PR #9**, both fixed in it: `caption` was being used
as a fallback for alt text (a caption is display copy, often a credit — it
is not a description), and `year:desc` alone is not a total order, so paging
an unordered tie can hand back one slug twice and miss another, which would
quietly stop `generateStaticParams` building a page that had not changed.
Both sources now sort year descending **then slug ascending**, so their
agreement is by construction rather than coincidence.

Verified against Strapi 5.60 + Postgres 16 standing up for real, seeded
with the two live case studies through the admin content-manager API and
read back through a read-only token:

| Check | Result |
|---|---|
| `list` / `bySlug` / `slugs` vs the local source, 9 queries | byte-identical |
| draft-only entry | invisible to all three methods |
| cover with no alt text | dropped, warning logged |
| cover with alt text | mapped, `/uploads/…` absolutised against `STRAPI_URL` |
| `liveUrl` corrupted in the database, past Strapi's validation | caught at the boundary, message named `liveUrl` |
| bad token / missing `STRAPI_URL` | message names the fix |
| `revalidateTag("case-studies")` | flips the answer immediately |
| `CONTENT_SOURCE=local` build | passes, both pages prerendered |

No component changed, and no page knows which source answered.

## The review gate

`npm run house-rules` (`scripts/house-rules.mjs`) turns the silently-breaking
rules into a pass/fail: the global/feature split, deep imports, white-on-brand,
pill radii, raw hexes, placeholders reaching the DOM, and every colour token
measured against the table in `CLAUDE.md`. It is self-tested — reinstating
`#5E5E66` or deleting a token's table row both fail it.

`.github/workflows/ci.yml` runs typecheck, the house rules, and a
`CONTENT_SOURCE=local` build on every PR. `.github/pull_request_template.md`
carries the checks CI cannot make: the two review axes, and the five states
that have to be looked at.

**Review is local until Copilot is back (decided 2026-12-15, #122 and #124).**
Copilot review is off until January (spend, see #111), so `worktree.config.json`
sets `"review": "local"`. The reviewer is the author's own session: `/code-review`
then `/house-review`, run on the range. That is not independent of whoever wrote
the change, and the PR says so. The gate (`node scripts/worktree.mjs gate <pr>
<head sha>`) passes any head in this mode and posts one comment per head,
"Local review for head `<sha>`", so the PR records who passed it without a Copilot
review. There is no resolve rung: no review threads arrive, so
`/resolve-review-suggestions` is not part of the chain while the mode is local.
Switching back is one line in `worktree.config.json`; the earlier Copilot design
(merge gate on the reviewed head, owner waiver) is in `docs/factory/DESIGN.md`,
"Copilot-on-head merge rule", and `docs/agents/copilot-review.md`.

**Known wrinkle:** the rungs and the gate read `worktree.config.json` from the
main checkout, not the worktree, so a config change only takes effect once it is
merged. A PR that flips `review` is still gated by the old mode.

**The rung block** (#77, PR #79). Every station ends by printing the full
`Rungs for Issue <n>` block, finished rungs ticked and the next one marked, so
the next station can be pasted into a new terminal. `/finish-work` prints
the finished issue's block too, even when it refuses, and on success also offers
the next issue with its `start-work #<n>` rung. The block is generated from live state by `node scripts/worktree.mjs rungs <issue>`
(#84; template only in `scripts/worktree/rungs.mjs`), a `Stop` hook enforces it, and
`docs/agents/rungs.md` holds the rules. There is no `verify` station since #104: `finish-work`
marks the PR ready, which starts the `verify` check on GitHub, then merges. In Copilot mode `resolve-review-suggestions` ticks only when no thread is left open; in local mode that rung does not exist.

`docs/agents/*.md` configures the mattpocock engineering skills. The GitHub
template there had to be rewritten against `gh api` REST: every `gh issue`
and `gh pr` subcommand routes through GraphQL, which is blocked in cloud
sessions and returns 403.

## Open items

- **#111, spend guardrails: half done (checked 2026-12-14).**
  - *Done:* scope 2, the owner waiver. It shipped through #114 (adu-factory#75) as
    `--waive-review "<reason>"` on `gate` and `finish` in `scripts/worktree.mjs`.
    `docs/agents/copilot-review.md` has "When Copilot cannot review (no credits)".
  - *Left:* scope 1, the spend script. `scripts/spend.mjs` does not exist. The one
    measured review cost (68.17 credits, about $0.68) is in `docs/agents/copilot-review.md`.
    The script's open question is whether it warns at session start; see #111.
    Lower priority while Copilot review is off (no review spend to guard until January).
- **#113, model routing policy: open, docs only.** Nothing in the repo implements it;
  all four factory roles still run on the strong tier. The policy is not settled, and the
  implementation follow-up belongs in adu-factory, not here.
- **#112, factory dashboard:** it shows cost by model and role, so it depends on the
  two items above. See #111 and #113 for what feeds it.
- `public/sequences/hero/` is now unused. Keep or delete depending on
  whether a commissioned render is ever planned.
- **Monogram asset** (the AD orbit mark) still missing. Needed for the
  favicon and the orbit loader. The nav no longer needs it: below `sm` the
  bar wraps to two rows (wordmark + CTA, then the four links) at 108px, and
  the wordmark stays legible at 22px. A monogram would let that collapse to
  one row. The **wordmark** is now in the repo at
  `public/brand/adu-dev-wordmark.png`, pulled from the canvas (988x333,
  light-on-transparent). The dark-on-light variant is still canvas-only.
- **Resolved 2026-11-30 (#44):** the 9 `react-hooks/refs` errors in
  `forge-scene.tsx` are fixed and `npm run lint` is a CI gate, also part of
  `npm run verify`.
- **Review findings on PR #1 (#106): both fixed in #108.** The 180ms UI
  duration is a token, and the root layout owns the single `<main id="main">`
  skip-link target; the boot check asserts it on every route. None are open.
- **Playwright timing.** Scene 02's pin changes the document height, so a
  fixed `waitForTimeout` after load measures the page before ScrollTrigger
  has refreshed — it reports `max` ≈ 1320 instead of 4020 and every
  scroll-state assertion comes back wrong. Wait on a readiness condition
  (`waitForFunction` until the glass appears), never a sleep. This cost an
  hour of chasing a regression that was not there.
- **A Postgres cluster cannot live in the session scratchpad.**
  `/tmp/claude-0` has its mode reset to `700 root` part-way through a cloud
  session, so a cluster running as the `postgres` user dies mid-write with
  `could not open file … Permission denied` and every Strapi call then
  returns 500 that looks like a bad query. Put the data directory under
  `/var/lib/postgresql` instead; logs can stay in the scratchpad.
- **Only one `next dev` runs at a time** — a second instance exits with
  "Another next dev server is already running" and prints the PID to kill.
  Start it with `setsid` and kill it by that PID: killing a plain
  background `next dev` takes the shell with it, which truncates whatever
  came after.
- **`pkill -f "next start"` matches its own command line** and kills the
  shell running it, which silently truncates whatever came after — including
  a build. Use a distinct port per run instead.
- **`NEXT_PUBLIC_CONTACT_EMAIL` is set in Vercel**, so every CTA opens a
  mailto. It is not set locally, so `npm run dev` shows the fallback (links
  to the work instead). That is the intended behaviour, not a bug. No
  address is hardcoded anywhere.
- **Resolved 2026-11-30:** the `main-protection` ruleset has the `deletion`
  rule (Restrict deletions) active again, and the stale remote branches
  `scene-01-title-hold-and-nav` and `allow-scoped-pr-merge` are gone.
- **Old note, now stale — nav routes that did not exist.** `/work`, `/services`, `/platform`,
  `/writing` and `/contact` all 404 until step 1-3 land. The hrefs are in
  `src/features/chrome/lib/nav-links.ts`. **Departure from the board:** it
  drew Writing and Start-a-build as same-page anchors (`#writing`,
  `#contact`) because it is one long board; they are routes here because the
  site is not. `Dashboard.dc.html` → `/platform` is the same remap.
- **Two canvas values were overridden, both deliberately:**
  - The Home board draws the quiet second display line at `#5E5E66`, which
    measures **2.98:1** on `--color-ground` and misses the 3:1 large-text
    floor. Built as a new token `--color-ink-mute: #6b6b73` (3.6:1),
    display sizes only. The board should be updated to match.
  - The board sets the h1 at weight 700; Foundations and `CLAUDE.md` both
    say 800 display. Built at 800. One of the two boards is wrong.
- **Scene 01's stagger/travel differ from the Foundations motion tokens.**
  The Scroll spine gives scene 01 `y 24 -> 0` and 80ms apart; Foundations
  caps travel at `y 16px` and stagger at 60ms. The scene-specific numbers
  were used. Worth reconciling on the canvas.
- **Scene 01's first statement wraps to two visual lines** at every width
  (`max-width: 16ch` against a 25-character string), so its mask sweeps the
  whole two-line block as one. Per-visual-line masking would need SplitText.
  This is what the board draws, so it was left alone.
- **Every `[BRACKET]` on the canvas is a placeholder.** Real figures
  needed: service prices, momo-audio Lighthouse/LCP, contact email,
  company number, years. Where no number exists, the honest "not yet
  measured" line stays — see the Content rule in CLAUDE.md.
- **`work.json` carries empty `result.metrics`** for both case studies,
  with a note saying not yet measured. Replace with real figures only.
- Repo is **public** (for Actions minutes). Keep prices and client detail
  out of committed files until it goes private.

## Stack as built

Next.js 16.4.4 · React 19.3.1 · TypeScript strict (`noUncheckedIndexedAccess`)
· Tailwind v4 (`@theme` holds the brand tokens) · Zod 4 · GSAP 3 +
`@gsap/react` · three + @react-three/fiber · motion. `npm run build`
passes; type errors fail the build.
