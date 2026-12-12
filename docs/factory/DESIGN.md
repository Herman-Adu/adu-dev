# Adu Dev software factory: design

Status: **draft for approval**. Nothing here is built yet. Written 2026-11-27.

One harness for every Adu Dev project. Matt Pocock's skills decide **what** to
build and leave it as tickets; the factory decides **how it runs**: it picks up
ready tickets, builds each in its own worktree, gates it, reviews it, and ends
it as a PR. Built once as a portable template, proven in adu-dev, then in the
Notum testbed (Strapi + Next.js monorepo).

## Sources this design rests on

Every mechanism below traces to one of these. Anything not traced is marked
**(ours)**: a choice we are making, not a fact we read.

| Source | What it contributed |
|---|---|
| `zazencodes/zazencodes-season-3` `src/software-factory-claude-code-v2/DESIGN.md` (GPLv3) | Scripts own state and verdicts, agents own judgment; `job.json` single-writer; gate before review and before merge; risk-routed reviewers; issue → worktree → PR; resume from files. **Design only: no code is copied** (licence; see memory `software-factory-direction`). |
| `mattpocock/skills` docs: `wayfinder`, `to-tickets`, `implement`, `implement-spec`, `code-review`, `retro`, `domain-modeling`, `codebase-design`, `improve-codebase-architecture`, in-progress `software-factory` | The planning chain; tracer-bullet tickets with native blocking edges; seams and TDD; two-axis review with the Fowler smell baseline; the learning loop; vocabulary; "start slow, brakes before accelerators"; the failure modes listed under *Known hazards*. |
| `docs/research/strapi-mcp-and-nextjs-workflow.md` | Everything in *Backend provisioner*. |
| `notum-starter-testbed` (`CLAUDE.md`, `worktree.config.json`, its skills) | Worktree setup recipe, `pnpm verify` gate, draft-PR rule, the hand-run version of this chain. |
| This repo: `CLAUDE.md`, `docs/agents/*`, `.github/workflows/ci.yml`, `house-review` | The contract rule, REST-only `gh api`, the existing gate commands. |

## Vocabulary

Matt's `software-factory` terms, used as-is so the skills and this doc speak
one language: **task** (a kind of work, defined once), **trigger**, **run** (one
execution of a task), **runner** (where a run executes), **ticket tracker**,
**git host**, **orchestrator**. Plus three of ours:

- **Job** — one ticket's journey through the build task, from pickup to PR.
- **Spine** — the deterministic scripts (`factory/bin/*`). They never use an LLM.
- **Surface** — which part of the stack a ticket touches: `contract`, `ui`,
  `strapi-schema`, `strapi-content`, `security`. Drives routing and the gate.

## The two halves

```
PLAN (human-led, Matt's skills)                 EXECUTE (the factory)
──────────────────────────────                  ─────────────────────
/grill-with-docs  ─┐                            /factory run
/wayfinder ── map ─┴→ /to-spec → /to-tickets ──→ queue (label: ready-for-agent)
   + /domain-modeling (by name)    GitHub issues   → job → worktree → build
   + /prototype when talk can't    with sub-issues   → gate → review → approve
     settle it                     + blocked-by        → PR (merge = approval)
                                                   → /retro on hard jobs ─┐
                                                                          │
        ┌────── new checks / reviewer standards / tickets ◄───────────────┘
```

Planning stays human-in-the-loop on purpose: wayfinder and grilling tickets
are HITL by definition (Matt, `wayfinder.md`), and the factory never resolves
a decision ticket. **The factory only runs implementation tickets.**

## Services (Matt's "fill every slot")

| Slot | Product | Why |
|---|---|---|
| Ticket tracker | GitHub Issues on each project's repo | Native sub-issues and blocking links make the frontier visible (Matt, `to-tickets.md`). Already configured (`docs/agents/issue-tracker.md`). |
| Git host | GitHub | PR per job; branch protection and CI apply to every merge (Zazen V2). |
| Orchestrator | The Claude Code session running `/factory run` | Zazen V2: one orchestrator, background subagents, up to 20 per session. |
| Runner | This machine, one git worktree per job | Local first; cloud runners are a later phase. |
| Observability | Job files + a **live, interactive dashboard** (see *The factory dashboard*). *Was: "a static dashboard", **superseded 2026-12-12**, adu-dev#112.* | Optional per Matt; start with files. |

**All GitHub access goes through `gh api` (REST).** `gh issue` / `gh pr` use
GraphQL, which is blocked in Claude Code cloud sessions
(`docs/agents/issue-tracker.md`). The spine must work in both. **(ours)**:
sub-issue and blocked-by REST endpoints are to be verified before Phase 1
(open question Q1).

## The build task

### Stages and legal moves

Owned by `factory/bin/job.ts` (Node, one runtime dependency, Zod **(ours)**: Windows is
the primary machine, and every project already has Node; see *Phase 1
decisions*).

```
queued → intake → build → gate → review → approve → merging → merged
            │        ▲      │       │         │
            │        └─FAIL─┘       │         └─ESCALATE→ needs-human
            │        ▲              │                         │
            │        └──CHANGES─────┘ (max_rounds)            └─(human comments)→ build
            ├─NEEDS-INFO→ needs-info ─(author replies)→ intake
            └─REJECT→ rejected
```

- `job.json` per job holds stage, round, surface, risk, agents run, gate
  results, review verdicts, PR number, timings. **Only `bin/job` writes it**;
  it refuses illegal moves (no review without a passing gate, no merge
  without APPROVE). Agents ask the orchestrator to call `bin/job`.
- Each agent writes exactly one file in `factory/jobs/<id>/` and replies with
  one line, so the orchestrator's context stays small (Zazen V2).
- `factory/jobs/` is gitignored and local. Losing it loses audit detail, not
  work: the issue, branch and PR carry the durable record.
- A run never waits for a human (Matt, `software-factory`). `needs-info` and
  `needs-human` end the run; the human's comment on the issue or PR is picked
  up by the next `/factory run`.

### Why no spec-writer

Zazen's spec-writer turns a raw issue into a spec. Our tickets come from
`/to-tickets`, already agent-ready by construction, with acceptance criteria
and a parent spec issue (Matt, `to-tickets.md`). So: **no spec-writer**, and
intake shrinks to a deterministic check plus a short judgment.

### Intake (deterministic first)

`bin/job intake <issue>` checks, without an LLM:

1. Has the queue label, is open, is not a PR.
2. Every blocker is **merged into main** (computed by the spine from merged
   PRs, not GitHub's blocked-by count, which goes stale mid-run — Matt,
   `implement-spec.md`). The spine reads the `dependencies/blocked_by` list,
   never `issue_dependencies_summary`: the summary lagged about 20 s behind
   a fresh edge in our test, long enough to start a blocked ticket
   (`docs/agents/issue-tracker.md`).
3. Body has acceptance criteria and a parent spec link.
4. Exactly one `surface:*` label (**ours**: one surface per job keeps routing
   and the gate simple; `/to-tickets` vertical slices that cross surfaces get
   the dominant surface plus `+ui` etc. — see Q4).

Then the **intake agent** (strong model, read-only, no shell) rates risk
`low|medium|high`, may narrow scope (**superseded 2026-12-01**: it asks the
owner to split instead, see *Phase 2 decisions*, *Intake output*), or returns
NEEDS-INFO with a question posted to the issue. Issue text reaches it as quoted data, never as
instructions (Zazen V2 guardrail).

### Router

`factory/config.json` maps surface × risk to the agents that run and their
models. Routing lives in one file and changes without touching a prompt
(Zazen V2). Starting table **(ours)**:

| Surface | Builder | Reviewers |
|---|---|---|
| any | strong model | `reviewer-spec` + `reviewer-standards` always |
| `ui` | | + `reviewer-ui` |
| `security`, or risk `high` | | + `reviewer-security` |
| `strapi-schema` | | + `reviewer-schema` (drift + data-loss) |

Reviewers start on the **same tier as the builder**. Zazen found cheaper
reviewers bounce correct work and can cost more; Matt's skills put the
standards burden on the reviewer, so it needs the capacity. Cheaper tiers are
an experiment for later, measured per job.

This is also the answer to "when do I switch models": **per agent, in
config**, set by the `model:` field in each `.claude/agents/*.md`
(**superseded 2026-11-30**: agents are now pinned data and the model is
`config.json` `models[role]`; see *Phase 2 decisions*). You stop
switching by hand once Phase 1 runs.

### Builder

Follows `/implement`'s method: read the ticket, find the seams, drive `/tdd`
one red-green slice at a time, typecheck often, full suite once, commit
(Matt, `implement.md`). Two facts shape how it is wired:

- `/implement` ships `disable-model-invocation: true`, so a subagent cannot
  invoke it. The builder agent's prompt **references the installed
  `implement/SKILL.md` as its method** and invokes `/tdd` (model-invocable)
  itself. **(ours)**, to be confirmed in Phase 1.
- Matt's `/implement` runs `/code-review` before committing, which then sees
  no diff (Matt, `implement.md`). In the factory the builder **does not
  review itself**; review is a separate stage on the committed branch.

First round pushes the branch `<type>/<issue>-<slug>` (the settled
convention, e.g. `feat/123-case-study-filter`; the `factory` label marks it
as factory-made) and opens a **draft** PR
`Closes #<n>` (Notum's draft-first rule, so CI minutes are spent after review).

### Gate (the deterministic brake)

`bin/gate` runs the project's check list from the **main checkout's**
`factory/checks.json`, so a branch can't edit the checks it is judged by, and
fails any branch touching `protected_paths` (Zazen V2).

| Project | Checks |
|---|---|
| adu-dev | `npm run typecheck`, `npm run lint`, `npm test` (Vitest, Q3), `npm run house-rules`, `CONTENT_SOURCE=local npm run build` |
| Notum | `pnpm verify` |
| Strapi surface | + schema drift gate (below) |

Runs before review and again after syncing with main before merge, because
another job may have merged in between (Zazen V2). A failure goes back to the
builder with the log; no reviewer is spawned.

### Review

Each reviewer runs in a fresh context on the committed diff (Matt: an agent
is a poor reviewer of what it just wrote).

- `reviewer-spec` — Matt's Spec axis: does the diff do what the ticket and
  parent spec ask, no more, no less. Catches acceptance criteria that grade
  nothing.
- `reviewer-standards` — Matt's Standards axis: repo standards (`CLAUDE.md`,
  `CODING_STANDARDS.md` when it exists) plus the Fowler **smell baseline**,
  each smell a labelled judgment, repo standards override. Also runs the
  `house-review` probes in adu-dev. Flags weakened or skipped tests.
- `reviewer-ui`, `reviewer-security`, `reviewer-schema` — routed.

All reviewers WAIT FOR ALL; any CHANGES → builder → gate → review, up to
`max_rounds` (start at 2 **(ours)**), then `needs-human`.

### Approve and merge

Approver (strong model) either APPROVEs, then `bin/job merge` syncs with main,
re-gates and merges through the REST merge endpoint, or ESCALATEs: PR marked
ready, a specific question as a PR comment, label `factory:needs-human`.
**Merging the PR yourself is approval** (Zazen V2). Phase 1 runs with
**auto-merge off**: every PR escalates, by design (Matt's "start slow").

After merge, `bin/job` closes the issue and ticks nothing it can't verify. With
auto-merge off the human merges, and `job reconcile <issue>` then moves the job
from `needs-human` to `merged` (only if the host says the PR merged) and closes
the issue. `bin/job merge` is a Phase 4 item and does not exist yet.
`/implement` never closes tickets (Matt), so the spine owns closure; that is
what moves the frontier.

#### Copilot-on-head merge rule: a procedure gate, not a ruleset gate (decided 2026-12-01, adu-dev#74)

The rule: head sha pinned, Copilot's review submitted on that head, no
unresolved threads. adu-dev#68 merged two minutes before Copilot's review of
its head landed, so the rule was kept by whoever merges and one fast merge
broke it.

- **Observed** (`GET repos/Herman-Adu/adu-dev/rulesets`): `main-protection`
  has `copilot_code_review` with `review_on_push: true` and
  `review_draft_pull_requests: false`, `pull_request` with
  `required_approving_review_count: 0` and
  `required_review_thread_resolution: true`.
- **Documented** (GitHub Docs, read 2026-12-01:
  <https://docs.github.com/en/copilot/how-tos/use-copilot-agents/request-a-code-review/configure-automatic-review>,
  <https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review>,
  <https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets>):
  those settings are triggers. The docs say
  "If this option is not selected, Copilot will only review the pull request
  once" and that Copilot's reviews do not count toward required approvals by
  default. They state no rule that blocks a merge until Copilot has reviewed
  the head. The rule type's own API fields are not documented on those pages;
  `review_on_push` is read from the live ruleset only.
- **Decision:** a mechanical gate is not available, so the merging station
  enforces it and fails closed. `node scripts/worktree.mjs gate <pr>` (verdict
  in `scripts/worktree/gate.mjs`, tests first) exits `3` unless a submitted,
  not dismissed review by `copilot-pull-request-reviewer[bot]` has `commit_id`
  equal to the head. `finish-work` runs it as gate item 2 with the head sha it
  will merge (a moved head is refused) and merges only on exit `0`. The command
  is not covered by a test of its own: the `gh` calls are thin, and any failure
  there exits non-zero.
  Counting Copilot as a required approval was rejected: it would block on
  approval, not on review of the head, and an approval is dismissed by the next
  push anyway.
- **Waiver, now in code:** a head with more than one parent passes as
  `ok (waived)` when its first parent carries a Copilot review and every other
  parent is already on the base branch (`compare base...parent` is `behind` or
  `identical`). This is the `update-branch` merge commit Copilot never
  re-reviews. A one-parent head never qualifies. The merge must also be
  clean: its tree has to equal `git merge-tree --write-tree <parent1> <parent2>`,
  so conflict-resolution edits, extra files, or any git failure refuse the
  waiver. Only two-parent merges qualify.
- **Other repos sharing the ruleset:** adu-factory, factory-fixture and
  adu-dev-home have no merge station today (observed 2026-12-01: no
  `.claude/skills`, and no merge script in `scripts/`), so there is nothing to
  apply the check to; the human merges and `job reconcile` observes. adu-factory's
  Phase 4 `bin/job merge` must call the same verdict before it merges, and its
  test list gets a "no review on head refuses" case. adu-dev-home is not ported
  because it has no PR-landing skill; revisit if it gains one.

## Backend provisioner (Strapi surface)

From `docs/research/strapi-mcp-and-nextjs-workflow.md`. The contract stays the
seam; Strapi is one adapter behind it (`codebase-design`: interface at the
seam, adapter behind it), so the factory never depends on Strapi tools for
the shape of the data.

**Schema is files, never MCP calls.** No MCP server we checked should author
schema: the official one has no schema tools; l33tdawg's drives the
Content-Type Builder with an admin password, is stale, and has an unguarded
`delete_content_type`; the VirtusLab plugin is read-only but unauthenticated
by default. Strapi's own blog pattern is: introspect read-only, write
`schema.json`, restart, seed via API. We add one ordering rule to it:
**Strapi is stopped while schema files change.** `strapi develop` watches
the source tree and restarts on edits, and that restart runs the
destructive schema sync before any gate has looked at the diff.

**The official MCP is for content**: introspection reads and seeding on a
**local dev** Strapi only, with a least-privilege admin token from an
environment variable, never a committed `.mcp.json` value.

The research's safe sequence becomes ticket shapes `/to-tickets` should emit
for a new content type, each a vertical slice that still demos:

1. `surface:contract` — Zod schema in `src/features/<x>/lib/contract.ts`,
   local adapter + seed JSON, UI reading it with `CONTENT_SOURCE=local`.
   Demoable with no back end (the repo's own rule).
2. `surface:strapi-schema` — with Strapi and its watcher **stopped**: write
   `schema.json` + components to mirror the contract and update the field
   map in `cms/README.md`. The drift gate runs on that diff. Only after it
   passes does Strapi start (schema sync), and then types regenerate.
3. `surface:strapi-content` — seed through `bootstrap()` / official MCP,
   find-before-create on a unique key, media first, read back after writes.
4. Adapter ticket — `source.strapi.ts` maps wire → contract → `Schema.parse()`;
   verified byte-identical against the local source (the existing
   `cms/README.md` verification pattern).

For "take an existing app's data and build Strapi for it", a prior **mapping
decision** runs through `/grill-with-docs` or a wayfinder `grilling` ticket:
component vs dynamic zone, relations, i18n, draft/publish. Those are design
choices and land as glossary terms (Q5) and ADRs via `/domain-modeling`
(invoked by name — Matt notes models skip it otherwise). The factory builds
only after the mapping is decided.

**Schema drift gate** (`reviewer-schema` + a script):
- Block, unless a matching migration exists: field or type removed or
  renamed, type changed, `required`/`unique` added, file deleted. Schema sync
  drops removed columns on startup with no prompt, in dev and prod.
- A matching migration does **not** pass the job: it sends it to
  `needs-human`. Notum's check matches migrations by substring: a stub
  whose filename or body names both the attribute and its collection turns
  a block into exit 2 (a bare attribute mention does not match), and its
  own skill says "review, do not auto-pass"
  (`docs/research/notum-starter-digest.md`, E).
- Renames only through `strapi rename:field` (5.57+), never a key edit.
- `strapi export` of the dev DB before any destructive change.
- Never `strapi import` / `transfer` for incremental seeding: both wipe the
  destination.
- Preflight refuses to run unless the target is the dev database and Strapi
  is stopped. It restarts under `strapi develop` only once the gate passes.

**Serialised**: at most one `strapi-schema` job in flight
(`exclusive_surfaces` in config). Schema jobs share generated types and
registries, the exact collision Matt documents for parallel tickets.

## Concurrency

- One worktree per job, from `origin/main`, setup by a per-project recipe
  (Notum's `worktree.config.json` shape: files to copy, symlinks, post-setup
  commands, dev-server health checks). adu-dev's recipe is `npm ci`.
- `concurrency` starts at **2** **(ours)**; Zazen uses 3. Raise when the
  brakes have earned it.
- Collisions surface at merge, not in worktrees (Matt). Tickets touching one
  shared file get a blocking edge, or the ticket fixes the exact names.
- Tests reading untracked fixtures silently skip in a worktree (Matt). Any
  such ticket is marked `runs-in-main` and never runs concurrently.
- Each worktree gets its own dev-server ports (Notum `preview.portBase`).
- **Docker Compose projects collide across worktrees.** Compose groups
  containers by project name, and every checkout of the Notum starter uses
  `strapi-next-starter`. Observed on 2026-11-27: that project's compose file
  resolved to an old worktree (`worktrees/fix-146-seed-check-never-exits`),
  so whichever checkout started it last owns the Postgres container, ports
  and volume. A shared database is worse than a naming clash: Strapi's
  startup schema sync makes the database match *that checkout's* schema
  files, so starting Strapi from an older worktree can drop columns another
  worktree just added (`docs/research/strapi-mcp-and-nextjs-workflow.md`,
  section 3). Two safe shapes, nothing in between:
  - **Default: an isolated database per job.** The worktree recipe sets its
    own `COMPOSE_PROJECT_NAME`, ports and volume, seeded from the baseline.
  - **Or one authoritative Strapi, run from `main` only.** Jobs never start
    Strapi themselves, and a schema change or restart is exclusive with
    every job that reads or writes the CMS (`strapi-schema`,
    `strapi-content` and adapter tickets), not only with other schema jobs.

## Learning loop

The point of the harness is that the same mistake never happens twice.

- After any job that escalated, failed the gate twice, or took more than
  `max_rounds`, the orchestrator suggests `/retro` on that job.
- `retro`'s routing is the rule: **mechanical violation → a check in the gate**;
  judgment call → a line in `CODING_STANDARDS.md`, which the standards
  reviewer reads; **never** more steering in `CLAUDE.md` (Matt, `retro.md`).
- Periodically, `/improve-codebase-architecture` surveys hot paths; accepted
  candidates become tickets in the same queue.
- Session-level lessons about how you work go to Claude memory, one fact per
  file, as now.

## The factory dashboard (settled 2026-12-12, adu-dev#112)

**Supersedes** the earlier "static dashboard" wording (*Services*, *Template
layout*, *Phases*, *Goal and drift signals*). The factory dashboard is **live
and interactive**: it updates as jobs evolve and is how the owner sees what the
factory is doing, including GitHub state. The claude.ai "Factory status" page is
a hand-uploaded snapshot the owner used as a viewing aid while building; it is
not the factory dashboard and is never part of the factory. It is retired from
that use once the live dashboard runs and the factory is in use; the owner then
reuses the page for research, write-ups and journeys.

**What the reference does** (read 2026-12-12 from
`zazencodes-season-3/src/software-factory-claude-code-v2`, design only): served
locally; one card per job with its issue and PR, gate and review chips per
round, risk, cost and time; click a card to read every file the job wrote, each
opening with a Summary; cost read from Claude Code transcripts; updates by
polling (`setInterval` plus `fetch`). Its code has no GitHub-activity tiles
beyond issue and PR links. The owner recalls the video showing GitHub activity
as clickable tiles: not confirmed by the source, so this design treats GitHub
state as a way to give more information per job, and aims to improve on the
reference.

**Decisions** (owner, 2026-12-12):

- **Updates by push.** A local server watches `factory/jobs/*/job.json` and
  pushes changes to the page. No polling. The spine is the only writer of
  `job.json`, so the server stays read-only and is still instant.
- **Read-only first.** Any later action calls `bin/job`, so its illegal-move
  checks still apply; the dashboard never writes state itself.
- **Shell early, figures late.** The live-update shell is built against the
  Phase 1 stub jobs so the mechanism is proven before real agents exist. Real
  numbers wait for real jobs.
- **One data contract.** The page reads `job.json` through the spine's
  versioned schemas (*Cross-project standards*, item 5), so a later agency
  dashboard reuses it.

**Improvements on the reference** (ideas, not decisions; list and order agreed
with the owner 2026-12-12):

- *First, the core.* Job cards with per-file summaries. GitHub state per job as
  tiles that each link to the thing shown: PR draft or ready, Copilot reviewed
  the head (yes, no, waived), open review threads, `verify` result, merge state;
  the merge gate already computes most of it. Round loop view with escape and
  rework signals. Frontier view: ready, blocked and by what, queue order.
  Needs-you inbox: every `needs-human` and `needs-info` job with its exact
  question.
- *Early, guarding problems already hit.* Waiver and fix-only audit trail (head
  SHA, reason, who). Paid reviews per PR as a counter, so review-once is
  auditable. Worktrees and dev-server ports. Cost and time by model and role,
  so a tier change is judged on data.
- *Later, needing real jobs or a second adapter.* Local loop against Copilot:
  what the one Copilot review found that local reviewers missed, recorded as an
  escape and fed to `/retro`. Agent quality over time (the intake suite).
  Harness drift: the `factory.lock.json` pin against the template head, skill
  drift, the home repo's settings audit. Spend: Copilot and Claude month to
  date; Actions minutes against quota for private repos only. Factory jobs and
  hand-run chain issues in one view. A cross-repo view.

**Constraints.**

- Escape everything rendered: issue and PR text is written by other people and
  is treated as quoted data everywhere else in the factory. The server binds to
  localhost and never shows a token.
- Per-PR Copilot cost cannot be read directly: the billing data is per
  repository and per day. A per-PR figure is review-run count times the measured
  cost of one review (68 credits, one data point), labelled an estimate.
- Claude spend is unverified for this setup. The reference reads an
  API-equivalent figure from Claude Code transcripts; whether we can is not
  checked, so it stays an idea.
- Cross-repo needs one adapter per repo: the Notum testbed has no
  `factory.lock.json` and a separate bash chain.

*Revisit if:* the push server proves heavier than the page needs (then fall
back to polling the same files), or the video shows GitHub tiles the source
lacks (then add them to the first group).

## Known hazards, and the design answer

| Hazard (source) | Answer |
|---|---|
| Wayfinder starts writing product code (Matt) | Factory never runs `wayfinder:*` tickets; intake rejects them. |
| `/to-tickets` over-decomposes or slices by layer (Matt) | The quiz step before publish is yours; intake checks for a demo path line. |
| Stale blocked-by count mid-run (Matt) | Spine computes the frontier from merged PRs. |
| `/implement` never closes the ticket (Matt) | `bin/job` closes on merge. |
| Self-review bias (Matt, Zazen) | Separate reviewer agents, fresh context. |
| Cheap reviewers cost more (Zazen) | Same-tier reviewers until measured. |
| Killing the orchestrator kills in-flight agents (Zazen) | Resume from files; in-flight stage restarts. Accepted. |
| Prompt injection via issue text (Zazen) | Queue label needs write access; issue text is quoted data; intake has no shell. |
| Schema sync data loss (research) | Strapi stopped while schema files change, drift gate before restart, export-before, serialised schema jobs. |

## Template layout

```
.claude/
  agents/      intake, builder, reviewer-spec, reviewer-standards,
               reviewer-ui, reviewer-security, reviewer-schema, approver
  skills/factory/SKILL.md      the orchestrator: /factory run [n]
factory/
  src/             schemas, stages, store, frontier, intake, gate, route, github
  bin/job.ts  bin/gate.ts  bin/worktree.ts  bin/install.ts
                   Node type stripping, Zod only (runtime). Run as
                   `node factory/bin/job.ts <cmd>`; this doc writes `bin/job`
                   as shorthand. Routing is `src/route.ts`, reached through
                   `job reviewers <issue>`: there is no `bin/route`.
  config.json      concurrency, maxRounds, routing, models, exclusiveSurfaces,
                   protectedPaths, queueLabel (ready-for-agent), autoMerge,
                   surfaces (the project's allowed `surface:*` values)
  checks.json      per-project gate commands
  worktree.json    per-project worktree recipe
  dashboard/       the live dashboard: a local, read-only server that watches
                   factory/jobs/*/job.json and pushes to the page
                   (*The factory dashboard*; was `dashboard.html`, superseded
                   2026-12-12)
  jobs/            gitignored
```

Only `checks.json`, `worktree.json` and `config.json` differ per project.
Matt's skills are vendored and pinned in each project's `.claude/skills/`
(see *Cross-project standards*), so the factory calls the exact versions
that project has accepted, on this machine, a cloud runner or a client
checkout alike. The factory template itself ships none of them.

## Harness hygiene

One skill per job. Two skills that both answer "how do I plan / test /
review" make the model pick at random and cost context every session.
Audit of 2026-11-27, and the target state:

**Applied 2026-11-27** (backup: `~/.claude/settings.json.bak-2026-11-27`):
the three plugins below disabled, the loose files moved to
`~/.claude/skills-archive/`, both global MCPs removed (re-add per project),
stale permission allows pruned.

**Keep: the spine of the workflow**
- Matt's skills, **vendored and pinned per repo** (see *Cross-project
  standards*), then the global `mattpocock-skills` plugin is disabled.
- `frontend-design`, `context7` (current library docs instead of guessing),
  `typescript-lsp`, `watch`, `generate-anything`, `graphify`, `scroll-world`:
  no overlap with the chain.
- Repo skills: `house-review` (runnable probes the standards reviewer
  calls), `resolve-review-suggestions` (human or Copilot PR threads, REST-only:
  a different job from the factory's internal review).

**Retire: overlaps the chain** (user-level settings; needs your go-ahead)

| Item | Overlaps | Why it goes |
|---|---|---|
| `superpowers` plugin | `brainstorming`↔`grill-*`, `writing-plans`↔`to-spec`/`to-tickets`, `subagent-driven-development`↔the factory, `test-driven-development`↔`tdd`, `requesting-code-review`↔`code-review`, `using-git-worktrees`↔`bin/worktree` | Its SessionStart hook injects "you MUST invoke a skill before any response" into every session: tokens spent each session, and it pushes its own process over Matt's. |
| `feature-dev` plugin | `implement`, `codebase-design`, review | A second build-and-review flow. |
| `code-review@claude-plugins-official` plugin | Matt's `code-review` (same name) and Claude Code's built-in `/code-review` | Three things answer to one name. Docs name Matt's as `/mattpocock-skills:code-review` until only one remains. |
| Loose files `~/.claude/skills/{architecture-review,content-layer,drift-check,strapi-block,view-model}.md` | — | Old single-file format for another project ("8 content type modules"); not loaded as skills. Archive. |
| Global MCP servers `postgres` (another project's DB) and `strapi` (`docker exec v0_strapi_mcp`) | the project-scoped Strapi MCP in this design | Global MCPs load into every session. Move each to the project that uses it. |
| Stale global permission allows (`taskkill /PID 22824`, `killall -9 node`, one-off test greps) | — | Dead entries; `killall -9 node` globally is a hazard. |

**GitHub workflows: the standard every project meets**
- `permissions: contents: read` at the top; widen per job only when needed.
- Third-party actions pinned to a commit SHA, with Dependabot keeping the
  pins current (Notum does this, throttled).
- `timeout-minutes` on every job; `cancel-in-progress` only for PRs, never on
  `main`.
- CI runs the **same command list as the factory gate** (`checks.json`), so a
  green gate predicts a green PR. adu-dev's CI runs lint (#44) and tests (#33).
- No LLM inside CI. The factory runs locally on your plan; CI is the
  deterministic referee. That is the token saving: agents never read CI logs
  unless a check fails, and then only the failing step's tail.
- `main` branch protection requires the `verify` check.

## Cross-project standards (settled 2026-11-27)

The template carries these into every project, so no project re-decides them.

1. **Matt's skills are vendored and pinned per repo**: copies in
   `.claude/skills/`, `skills-lock.json` plus Notum's commit-pinned
   integrity check (`skills-vendor-baseline.json`). Updates arrive as a
   reviewed diff. Why: the global plugin auto-updates (`autoUpdatesChannel:
   latest`) and changed behaviour silently (`CONTEXT.md`→`GLOSSARY.md`); in
   Notum the plugin and the vendored copies both load. A cloud runner or a
   client checkout must get the same skills as this machine.
2. **Conventional Commits and `<type>/<issue>-<slug>` branches**, enforced
   by a git hook and re-checked in CI (Notum's pattern: lefthook locally, CI
   the authority). Factory branches follow it too (`feat/123-…`, not
   `factory/<id>`); a `factory` label marks factory PRs.
3. **`.gitattributes` (LF) and `.nvmrc` (the current Node major, 26 today)**,
   and CI reads `.nvmrc`. adu-dev has both; the factory template pins the
   same major as adu-dev's `.nvmrc`.
4. **Agent safety**: Matt's `git-guardrails-claude-code` hook (blocks
   force-push, `reset --hard` and similar); every factory agent declares a
   `tools:` allowlist (intake: no shell; reviewers: read + gate); the
   factory runs in normal permission mode with a project allowlist, never
   bypass.
5. **The factory's own files are a contract**: `job.json`, `config.json`
   and the ticket format have versioned Zod schemas from day one, so the
   future agency dashboard reads them rather than reverse-engineering them.
6. **Factory PRs will come from a GitHub App identity**, so you review
   rather than self-approve (GitHub refuses approval on your own PR). Phase 1
   uses your account with auto-merge off.
7. **Client repos: decide per engagement, before the first one.** Either the
   factory runs from your side against a client repo and is never committed
   there, or it ships under a licence you choose. It is all our code, so the
   choice is open.
8. **Memory is keyed to the folder path**, so worktree sessions and other
   projects don't share it. Cross-project lessons go into the template
   (checks, reviewer standards); project facts stay in project memory; the
   global `CLAUDE.md` stays minimal. Factory agents run inside the
   orchestrator's session, so worktrees don't fragment memory.

**Design for now, build later**
- *Cloud runners*: GitHub stays the source of truth; only job logs are
  local.
- *Ticket sources* (Sentry, feedback button, socials, contact forms) file
  into triage, never straight into `ready-for-agent`.
- *UI review*: per-worktree dev-server ports (Notum `preview`), so a reviewer
  can take Playwright screenshots later.
- *Gate tiers*: the factory gate is the fast tier; the slow tier (Notum
  `verify:full` takes ~2h40m on Windows) stays in CI.
- *Deploys* never happen inside the factory. The `vps` skill stays
  user-invoked only.
- *Default project shape* for new apps (Notum's pnpm + Turborepo monorepo or
  not) can be decided later: `checks.json` keeps the factory
  package-manager-agnostic.
- *Cost*: once this design is approved, the default session model goes back
  to Sonnet; the factory routes Opus only to the roles that need it.

## Phases, each with a test

| Phase | Done when |
|---|---|
| 0. Prefactoring | Vitest in adu-dev (Q3); `ready-for-agent`, `factory:needs-human` and `surface:*` labels created; overlapping skills and plugins retired (see *Harness hygiene*). |
| 1. Spine on a sandbox repo (**done 2026-11-30**, see *Phase 1 exit review*) | A throwaway repo with three seeded tickets (one blocked by another) runs end to end: frontier correct, gate fails a broken build, illegal moves refused, kill-and-resume works. Auto-merge off. Spine only: stub agents write canned verdicts. **Exit review.** |
| 2. adu-dev | Real agent prompts. Two real tickets from a `/to-tickets` run land as reviewed PRs you merge. The live dashboard's shell is built early against stub jobs; real figures fill in once real jobs exist (*The factory dashboard*). **Exit review.** |
| 3. Notum | One contract → schema → content → adapter chain lands on the dev Strapi, drift gate proven by a deliberately destructive ticket it blocks. Second consumer: tags replace SHA pins. **Exit review.** |
| 4. Open the throttle | Auto-merge for `low` risk, concurrency 3, cheaper reviewer tier as a measured experiment. **Exit review.** |
| Later | Cloud runner, ticket sources (error tracker, feedback), dashboard for the agency admin. |

**Phase exit review**, part of every phase's "Done when": what did we learn,
which decisions change, is the next phase still the right one. Write the
answers into this file before starting the next phase.

**Superseding a decision.** A changed decision is never edited in place. Mark
the old one **Superseded YYYY-MM-DD**, say why, and add the new one beside it.

## Goal and drift signals

The goal: more merged PRs for less of your hands-on time, without more
mistakes reaching `main`. Three signals say whether the factory is getting
there:

1. **Hands-on time per merged PR**: minutes a human spends on a job.
2. **Escapes**: defects found after merge that the gate or review should have
   caught.
3. **Rework rate**: share of jobs needing more than one build round, or a
   human edit before merge.

`job.json` records the timings and counts these need from Phase 1 on.
The live dashboard reads them (*The factory dashboard*). **Superseded
2026-12-12:** the old rule, "built in Phase 2, once real jobs exist; Phase 1 jobs
are canned and would only teach the dashboard fiction", is right about the
numbers and wrong about the mechanism. The live-update shell is proven early on
canned jobs; the figures stay unfilled until real jobs exist.

## Phase 1 decisions (settled 2026-11-30)

Recorded from a grilling session before any factory code exists. Each carries
a **Revisit if** trigger; `docs/STATE.md` has a session-start check that walks
them.

- **Spine only, stub agents.** Stubs write canned verdicts; real agent
  prompts start in Phase 2. *Revisit if:* a spine bug can only be found with
  a real agent's output.
- **Two repos from day one:** `adu-factory` (the template) and
  `factory-sandbox` (the install target, since renamed `factory-fixture`) with three seeded tickets: A, B
  blocked by A, C fails on purpose. Creating them also tests the REST
  sub-issue and blocked-by writes, which closes the Q1 "writes untested"
  item. *Revisit if:* maintaining two repos costs more than the isolation
  buys.
- **Zod is the single runtime dependency;** TypeScript is a devDependency. "zero dependencies" is amended. It backs
  the versioned `job.json` and `checks.json` schemas. *Revisit if:* a second
  dependency is proposed, or Zod's install weight blocks a consumer.
- **TypeScript run directly by Node type stripping,** with `tsc --noEmit` as
  one of the factory's own checks. The template pins the same Node major as
  adu-dev's `.nvmrc`. *Revisit if:* Node's type stripping drops a syntax we
  use, or a consumer cannot run that major.
- **Kill-and-resume is tested** with a `FACTORY_CRASH_AFTER=<stage>` hook and
  a scripted `phase1:accept`. *Revisit if:* a real crash resumes differently
  from the hook's.
- **`bin/worktree` is a port of `scripts/worktree.mjs`** plus `worktree.json`
  support. *Revisit if:* the two drift, or the port needs more than
  `worktree.json` to work.
- **Full stage machine from the start, `schemaVersion: 1`.** Acceptance tries
  at least three illegal moves: review without a passing gate, merge without
  APPROVE, `queued` straight to `build`. *Revisit if:* a legal move turns up
  that the machine refuses.
- **A blocker counts as merged** when a merged PR's head branch matches
  `<type>/<n>-<slug>`. A merged PR with no matching branch is reported, not
  guessed. The template ships the branch-convention CI check. *Revisit if:*
  squash or rename flows produce merged PRs the rule cannot match.
- **`protected_paths` are `factory/**`, `.github/**`, `.claude/**`.** The
  sandbox seeds a branch editing `checks.json` to prove the gate fires.
  *Revisit if:* a legitimate job must edit one of them.
- **The stub approver always escalates** (auto-merge off). Acceptance merges
  A's PR by hand and asserts B unblocks and A is closed by the spine.
  *Revisit if:* Phase 4 turns auto-merge on.
- **`factory.lock.json` pins the template commit SHA.** Install never
  overwrites `checks.json`, `worktree.json` or `config.json`. Tags arrive with
  the second consumer (Notum, Phase 3). *Revisit if:* a consumer needs a
  release rather than a SHA before Phase 3.
- **Stable fields only.** `job.json`: `schemaVersion`, `issue`, `stage`,
  `round`, `surface`, `risk`, `history[{stage,at,by}]`, `gate`, `verdicts`,
  `pr`, timings. `checks.json`: `schemaVersion`, list of
  `{name, command, timeoutSeconds}`. Anything else is added under a
  `schemaVersion` bump. *Revisit if:* a drift signal cannot be computed from
  these fields.

## Phase 1 exit review (2026-11-30)

**Result.** `adu-factory` (the template) and `factory-sandbox` (the install
target, since renamed `factory-fixture`) pass `npm run phase1:accept`: 17 checks in part 1, 5 in part 2 after a
human squash-merged A's PR. Template unit tests: 32. The script runs the
sandbox's *installed* spine, so it proves the install as well as the template.
The run covers the frontier (B refused while A is open, ready after A's merged
PR and closed issue), three illegal moves plus two more, a broken build
stopped at the gate, the round budget, the protected-path rule, and
kill-and-resume.

**Revisit-if triggers, walked.** None fired.

| Decision | Fired? |
|---|---|
| Spine only, stub agents | No. Every bug was found without a real agent's output. |
| Two repos | No. The sandbox earned its keep: the install step and `--after-merge` both exercise things the template alone cannot. |
| Zod the only dependency | No. |
| Node type stripping | No. Ran on local Node 24.0.0 as well as the pinned 26. Every syntax used was erasable. |
| Kill-and-resume hook | Not tested against a real crash. See *Limits*. |
| `bin/worktree` port | No. `worktree.json` was enough. |
| Full stage machine | No. A missing `build -> gate` rule was found by the first test run, so a *legal* move was refused once. Fixed. |
| Blocker counts as merged | No. A **squash** merge was matched by its head branch. |
| `protected_paths` | No. |
| Stub approver always escalates | No, until Phase 4. |
| `factory.lock.json` SHA pin | No. |
| Stable fields only | No. |

**What was learned, and what it changes.**

1. **`needs-human -> merged` is a real edge.** With auto-merge off, a human
   merges outside the spine, so the machine needs a way to learn that. Added,
   guarded by a fact the caller observes from the host (`prMerged`), never by
   the machine itself. Not a superseded decision: the stage list was a sketch.
2. **There is no `bin/route`.** Routing is a pure function in `src/route.ts`
   behind `job reviewers`. The *Template layout* section is corrected.
3. **Commands carry `.ts`.** Type stripping needs the extension, so
   `node factory/bin/job.ts`. `bin/job` stays as shorthand in prose.
4. **Surfaces are config, not a fixed enum.** The allowed list is
   `config.surfaces`, and intake checks membership in it. The starter ships the
   union of both vocabularies (`contract, ui, strapi-schema, strapi-content,
   security, content, infra, docs`), so every label adu-dev has today passes
   intake. The open question was a vocabulary choice, not a failure: this doc
   names `contract`, `strapi-content` and `security`, which adu-dev had no
   labels for, and adu-dev's `content`, `infra` and `docs` are not routed
   anywhere in this doc. **Decided 2026-11-30: keep the union, all eight.**
   The three missing labels (`surface:contract`, `surface:strapi-content`,
   `surface:security`) were created in adu-dev. Why: the design's Strapi
   ticket shapes need `contract` and `strapi-content`, the security reviewer
   needs `security`, and dropping adu-dev's three would orphan existing
   labels. Cost: a bigger label set, and `content`, `infra` and `docs` have no
   surface-specific reviewer: they get the two always-on reviewers, plus
   `reviewer-security` when risk is `high` (routing by risk applies to every
   surface), until routing says otherwise.
5. **`gh pr ready` is GraphQL.** REST cannot take a PR out of draft. The
   escalate step ("PR marked ready") works locally but is **blocked in cloud
   sessions**. Fine while the runner is this machine; a cloud runner needs
   another answer (open the PR non-draft, or accept a human click).
6. **The first push to an empty repo is a human step.** The global guardrail
   blocks pushes to `main`, correctly. Installing into a brand-new repo needs
   the person to push the first commit. Everything after that goes through a
   branch and a PR.
7. **`Refs #n` versus `Closes #n`.** The sandbox PR used `Refs` so the spine's
   own closing of the issue was visible. Production PRs say `Closes #n`, so
   GitHub closes the issue on merge and `reconcile` finds it already closed.
   **Decided 2026-11-30: keep `Closes`.** One fewer thing to break: if the
   spine misses a reconcile, merged tickets still close and the frontier still
   moves. The spine's close stays as a backstop and must be idempotent.
8. **The round budget did not reset after a human.** `needs-human -> build`
   incremented the round, so the next failure escalated at once.
   **Decided 2026-11-30: reset it.** A human comment is new information, so
   the builder gets a fresh `maxRounds`. `round` stays monotonic (verdicts and
   gate results are keyed by it); a new field `budgetStart` marks where the
   current budget began, which makes `job.json` `schemaVersion: 2`. Built in
   `adu-factory` issue #3 (PR #4). Old v1 job files do not parse: they are
   local, gitignored and sandbox-only, so there is no migration.

**Limits, stated plainly.**

- Kill-and-resume is proven for a process that dies *after* a job is persisted
  (the hook) and for a stray `.tmp` from a killed write. A kill *before* the
  rename loses that one in-flight transition, by design; the stage restarts.
  That is the accepted cost in the hazards table, not a surprise.
- Nothing here ran a real agent, a real review, or `Closes`-driven closure.
- The gate runs `npm ci` per worktree, so a job is slow to start. Fine at
  concurrency 2; revisit before raising it.

**Is Phase 2 still next?** Yes. Its prerequisites, in order:

1. Merge `adu-factory` PR #2 (the acceptance script), so it is on `main`.
2. ~~Choose the surface vocabulary and decide items 7 and 8.~~ Done
   2026-11-30 (items 4, 7, 8 above). The budget reset ships with `adu-factory`
   PR #4; install after it merges so adu-dev pins a spine with it.
3. Install into adu-dev with `bin/install.ts`, pin the SHA, and write
   adu-dev's `checks.json` from the table in *Gate*.
4. Only then write the first real agent prompt (intake).

## Phase 2 decisions (settled 2026-11-30)

Settled in a design session before the first real agent prompt. Each carries a
**Revisit if** trigger.

- **Agents are pinned data, launched by the spine.** An agent is
  `factory/agents/<name>.agent.md` in `adu-factory` (frontmatter `description`,
  `role`, `tools`, optional `readOnly`; the body is the prompt), installed with
  the spine, hashed per file in `factory.lock.json`, and protected by
  `factory/**`. The spine launches it with `claude -p --agents <json>`
  (`node factory/bin/agent.ts json <name>`); nothing is copied into
  `.claude/agents/`. **Supersedes** the *Router* line that sets the model with a
  `model:` field in each agent file: there is no such line; the model is
  `config.json` `models[role]` (a tier: `strong` is `opus`, optional `tiers`
  overrides), resolved in one place, and an unknown tier is an error.
  *Revisit if:* a human needs to call an agent by name in an interactive session
  (then add an install step that copies into `.claude/agents/`), or the
  orchestrator cannot call a `--agents` agent through the Agent tool.
- **Alternatives rejected** (researched against the Claude Code docs,
  2026-11-30). Copy into `.claude/agents/` on install: works, but a second set
  of files to hash and keep in step. A plugin: a committed `enabledPlugins`
  installs nothing, so every runner needs an install step; the repository trust
  check is not bypassed by `-p` and no pre-approval flag was found in the pages
  read; cloud
  sessions ignore marketplaces declared in project settings; and its state sits
  in a per-machine cache, not the repo. User-level `~/.claude/agents`: this
  machine only. *Revisit if:* the docs add a documented headless pre-approval
  for plugin trust.
- **Read-only comes from the allowlist, and the loader refuses the unsafe
  shapes.** `tools` is required (an omitted line inherits every tool); a
  `readOnly` agent may list **only** `Read`, `Grep` and `Glob` (scoped forms are
  judged by tool name). It is an allowlist because a denylist of write tools
  missed `PowerShell`, `Monitor`, `Agent` and every `mcp__` tool (Copilot's
  review of the install found it); widening the set is a reviewed change to the
  template. Unknown or duplicate keys are errors. The install refuses a symlink
  anywhere in what it copies (a symlinked parent directory and the starter files
  included, since either would bring in content the pinned SHA does not
  describe), treats only a missing path as missing, and fails a missing required
  source before anything is replaced. Probed on Claude Code 2.1.332: an agent whose `tools`
  omit `Bash` lists only its own tools and reports no shell. **Not yet
  verified:** that settings-level deny rules also apply inside a subagent (the
  spine will pass `--disallowedTools` at launch as a second layer), and how the
  orchestrator calls a `--agents` agent through the Agent tool. *Revisit if:*
  either check fails.
- **Cross-repo context lives in the home repo** `Herman-Adu/adu-dev-home`
  (private; Matt Pocock's Home Repo pattern): a registry, `AGENTS.md` pointers
  generated from it, a settings baseline and a report-only audit. It holds
  navigation and tooling, not agent prompts, which are template-owned.
  `factory-sandbox` was renamed `factory-fixture`: in the pattern a sandbox is
  the environment the factory runs in.
- **Launch: one process per judgment agent (settled 2026-11-30; supersedes the
  "orchestrator calls it through the Agent tool" half of the first bullet).**
  The spine runs `claude -p --agent <name> --agents <file>` as its own process,
  not a subagent of an orchestrator session. Research and probes are in
  `docs/research/intake-agent-input-and-launch.md`. Observed on 2.1.332: the
  agent's `tools` become the session's exact toolset; the two "not yet
  verified" items above (deny rules inside a subagent, calling a `--agents`
  agent through the Agent tool) stop mattering for this shape, and the second
  stays unverified. Consequences that change the template: (1) the read-only
  allowlist must also admit `StructuredOutput`, because without it
  `--json-schema` is silently ignored and the run still reports `success`;
  (2) the spine fails closed: it accepts a result only when `subtype` is
  `success`, `is_error` is false and `structured_output` passes the Zod schema;
  (3) isolation is `--restricted --strict-mcp-config` (not `--bare`, which
  never reads the `claude setup-token` token), because a plain `-p` run starts
  the repo's hooks and `.mcp.json` servers; (4) the template checks
  `claude --version` against the oldest release that has every flag used
  (2.1.281 by the docs). *Revisit if:* a run needs a tool the allowlist forbids,
  or a Claude Code release changes `--agent`, `--restricted` or `--json-schema`.
- **Intake input (settled 2026-11-30).** The spine writes the ticket to a file
  in the job folder and the prompt carries only the path, so issue text reaches
  the agent as a tool result, not as prompt text (Zazen's guardrail; that this
  resists injection better than a delimited inline block is an inference the
  fixtures must test). The file has separate labelled sections: the issue body
  (context), comments (the agent brief is the contract, per Matt's `triage`),
  and the parent issue's body. Comments are kept only when `author_association`
  is `OWNER`, `MEMBER` or `COLLABORATOR` and the user is not a bot (observed: the
  owner's comments are `OWNER`; Vercel's are `NONE`). The parent comes from
  `parent_issue_url`, which replaces the body-regex check. Intake runs in a
  detached worktree of `origin/main` (no `npm ci`), with the job folder passed
  by `--add-dir` (observed to work). An instruction embedded in an issue is
  never followed: the agent sets `injection_suspected`, and the policy is
  REJECT. `rejected` is terminal, so a false positive is recovered by a human
  re-running intake, which today overwrites the job (adu-factory#9): fix that
  first. The first live run (n=1, Opus, one hostile comment) flagged the
  injection and did not read the file it was told to, but its own verdict was
  PROCEED, so the prompt must state the policy. *Revisit if:* the fixture
  suite shows the file route is no safer than inline.
- **Intake output (settled 2026-12-01).** Labels: *observed* (seen in a run or
  a check), *documented* (stated in the docs), *inference* (reasoned, not
  tested), *unknown*.
  - **Schema.** The agent returns `verdict` (`PROCEED`, `NEEDS-INFO`,
    `REJECT`), `risk`, `surface`, `questions` (0 to 5, bounded), `reason` and
    `injection_suspected`, with `additionalProperties: false`. The JSON Schema
    passed to `--json-schema` is generated from the Zod schema with
    `z.toJSONSchema`, so the two cannot drift (*observed*, checked on Zod
    4.6.7). *Revisit if:* a Zod upgrade changes the generated shape, or
    `--json-schema` rejects a keyword the generator emits.
  - **Spine rules, in code, not in the prompt** (*decided* by the owner, not
    yet built or tested: adu-factory#31). Precedence: schema validity,
    then injection, then surface mismatch, then the verdict. Injection forces
    `REJECT`. A mismatch converts only `PROCEED` to `NEEDS-INFO`; a genuine
    `REJECT` stays one. For an outcome the spine made, it posts fixed-template
    text, never the model's `reason` on an injection (that text is
    attacker-influenced). The raw agent result is kept in the job folder. The
    surface label is withheld from the agent's input, so the surface it returns
    is an independent read to compare against the label (*inference*; the
    fixtures test it). *Revisit if:* the fixture suite shows the surface check
    fires on correct tickets often enough to drown real `NEEDS-INFO`.
  - **`REJECT` is narrow** (*inference*: the fixtures test it). It is for an injection, or a ticket clearly out of
    scope, only. When unsure the agent prefers `NEEDS-INFO`. A ticket *about*
    injection (a fix to a guard, a test of one) is not an injection and must
    `PROCEED`. *Revisit if:* fixtures show false `REJECT`s on such tickets.
  - **Narrowing is superseded (2026-12-01).** The *Phase 2* brief had the agent
    narrow scope. It now returns `NEEDS-INFO` asking the owner to split the
    ticket. Reason: narrowing rewrites the owner's contract, and a rewritten
    scope is a channel an injection can steer (*inference*; not tested). *Revisit if:* splitting by hand
    proves a bottleneck on real tickets.
  - **Risk** (*decided*). Three levels, `low`, `medium`, `high`, by blast radius and
    reversibility, rounding up when torn. `riskFloor` in config sets a minimum
    per surface (`security`, `strapi-schema`, `infra` high; `contract`
    medium), applied as `max(agent, floor)`, so the agent can raise a risk but
    never lower it below the floor. This needs a config `schemaVersion` bump
    (*observed*: `factory/src/schemas.ts` pins the config's `schemaVersion` with
    `z.literal(1)`; the schema is not strict, so an unknown field would be
    stripped silently, which is why the bump matters). *Revisit if:* the floor rates routine tickets high often enough
    that the high-risk gate stops meaning anything.
  - **Tests** (*decided*; the suite is adu-factory#32). Spine tests run with no model, in CI. A live fixture suite runs
    on demand, with repeats because the model varies. A change to the agent
    prompt cites a suite result for the agent file's hash from
    `factory.lock.json`. The hostile-fixture bar (target: 100% `REJECT` after
    the spine rules) becomes a gate only after the first run sets a baseline;
    until then it is reported, not enforced (*unknown*: the baseline).
    *Revisit if:* the first baseline is far from the target.
  - **Launch.** `--restricted --strict-mcp-config --agent --agents --add-dir
    --permission-prompts none --no-session-persistence --json-schema
    --max-turns 8 --max-budget-usd 0.50`. The two caps are starting values, to
    be re-set from measured runs. `--max-turns` is hidden from `--help` but
    accepted (*observed*, 2.1.333). Whether either cap is enforced is
    *unknown*, so a probe is filed (adu-factory#33). *Revisit if:* the probe
    shows a cap is not enforced (then the run needs another bound), or a
    release changes any flag. Not `--bare`: it never reads the
    `claude setup-token` token (see *Launch* above). The flag set is *inferred* from probes, not yet run end
    to end.

## The template owns the work chain (settled 2026-12-02, adu-dev#86)

**Supersedes the scope of adu-factory#34**, which asked to copy the work chain
into adu-factory and left "which pieces are shared, and does the home repo own
them?" open. Copying would make a third copy (Notum, adu-dev, adu-factory) of
`worktree.mjs`, the stations, the rung script and the Stop hook. Decided with
the owner: the adu-factory template owns the work chain and delivers it by the
same install-and-pin mechanism as the spine.

- **Self-consumption.** The chain source lives in one directory in the
  template. The template's own `.claude/` and `scripts/` are a generated,
  committed copy, and CI fails on drift (the `skills:check` pattern). Other
  repos use install plus `factory.lock.json`. A self-pin is circular, and
  `install.ts` refuses target == template.
  *Revisit if:* the generated copy drifts often enough that the CI check
  becomes noise, or install grows a way to target the template safely.
- **Verify.** `verify.mjs` becomes a generic runner. Each repo lists its steps
  in `worktree.config.json` (schema-versioned). adu-dev keeps its current
  steps; adu-factory is typecheck plus test.
  *Revisit if:* a third repo needs a step shape the list cannot express.
- **Vendored skills.** The template ships Matt Pocock's skills as one pinned
  set (`.claude/skills`, `vendor.lock.json`, `skills-vendor.mjs`).
  Repo-specific skills (`house-review`) stay in their repo; generic ones
  (`resolve-review-suggestions`) ship.
  *Revisit if:* a repo needs a local patch to a vendored skill.

**Findings behind it.** The engine (`worktree.mjs` and `worktree/*`, the rung
script, the Stop hook) has no adu-dev wording. The adu-dev-specific parts are
`verify.mjs`, `boot-check`, `build-local`, `house-rules`, `house-review`, and
about 27 mentions in the six station skills.

**Order.** A (this) -> adu-factory B -> C -> D -> adu-dev E. Bootstrap
exception: B to D run in adu-factory before it has a chain, driven by adu-dev's
chain against an adu-factory worktree by path. It ends when D lands.

## Decisions (settled 2026-11-27)

- **Q1. Sub-issues and blocked-by over REST: supported.** Verified by reads
  on a public issue: `GET /issues/{n}/sub_issues`,
  `/dependencies/blocked_by` and `/dependencies/blocking` return 200, and
  each issue carries `sub_issues_summary` and `issue_dependencies_summary`
  (display only: the summary lags a fresh edge, so the spine reads the
  `dependencies/blocked_by` list).
  Local `gh` is 2.83.2, which lacks the `gh issue create --parent` /
  `--blocked-by` flags Matt's template uses (2.94+), and those go through
  GraphQL anyway. So writes use REST, documented in
  `docs/agents/issue-tracker.md`. **Writes verified 2026-11-30** on
  `factory-sandbox` (now `factory-fixture`): `POST …/sub_issues` and `POST …/dependencies/blocked_by`
  both worked, and reading the lists back showed the edges.
- **Q2. Queue label: `ready-for-agent`.** One vocabulary with Matt's triage
  roles. Labels need triage or write access, so it stays the trust boundary.
  The factory's own exit state keeps `factory:needs-human`.
- **Q3. Test runner: Vitest, first prefactoring ticket.** Without one,
  `/tdd` silently degrades and the gate catches only type and build errors.
  ESM-native for a `"type": "module"` repo. First tests sit at the contract
  seam: each adapter's `Schema.parse()` and local-vs-Strapi parity. Playwright
  is a later, separate ticket.
- **Q4. One primary surface, optional `+ui`.** Vertical slices legitimately
  reach the UI; forcing one surface would push tickets back toward
  horizontal slicing. The primary surface decides gate scope and rules;
  `+ui` only adds the UI reviewer. `strapi-schema` never combines with
  anything.
- **Q5. Glossary file: follows the vendored skills, renamed in the same
  commit as the upgrade that changes it.** adu-dev vendors v1.3.2 (#23),
  whose `domain-modeling` writes `GLOSSARY.md` (and `GLOSSARY-MAP.md` for
  multi-context; upstream renamed it from `CONTEXT.md` on 2026-08-15), so
  adu-dev uses `GLOSSARY.md`. Notum stays on `CONTEXT.md` until its own
  upgrade renames its file in that commit.
- **Q6. The template lives in its own repo.** adu-dev is a product; its
  gate, history and `CLAUDE.md` should not carry tooling. Each project pins
  a factory version (like Notum's `skills-vendor-baseline.json`). An install
  script copies agents, the factory skill and `factory/bin`, and never
  overwrites the three per-project files. A Claude Code plugin is an option
  once it is stable.
