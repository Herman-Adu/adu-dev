---
name: verify
description: "Run the app-level verify and boot check in a worktree: typecheck, tests, house rules, skills drift, local build, then serve it and require 200 from every route. Station 5 of the work chain."
argument-hint: "<absolute worktree path>"
---

# Verify

Station 5. CI proves the PR compiles; this proves the app **answers**. It is the
same command list the CI `verify` job and the factory gate run, plus the boot
check CI does not.

The worktree's dev server shares its `.next` directory with the build, so stop it
first and start it again after:

```bash
node scripts/worktree.mjs dev stop "<worktree path>"
cd "<worktree path>" && npm run verify
node scripts/worktree.mjs dev start "<worktree path>"
```

(One `cd` inside the one command is fine; it does not persist.) With no path,
ask for it; the current directory may be the main checkout.

`npm run verify` runs `scripts/verify.mjs`: the steps in order, `CONTENT_SOURCE=local`
forced for all of them even if a copied `.env.local` says otherwise, naming the
failing step. `scripts/boot-check.mjs` serves the production build on :4310 and
requires a `200` from `/`, `/work`, every case study in `work.json`, `/services`,
`/platform` and `/contact`. It refuses a busy port rather than failing confusingly; pass a free
port as its first argument.

## Report

```
verify: pass | fail
failed step: <typecheck | test | house-rules | skills:check | build | boot-check>
output: <the failing lines, quoted>
```

After the report, print the rung block (`docs/agents/rungs.md`) as the last
thing in the message, with the `← next:` header on the first unticked rung
(`make-pr`, `resolve-review-suggestions` or `finish-work`). On a complete pass,
tick the `verify` rung with `(pass on <short sha>)`; on a fail leave it
unticked, name the failing step, and keep `verify` as the `← next:` rung.

Report the failing step and quote its output. Never claim a pass on a partial
run, and never skip a step to get green. Fix and re-run; if the fix is outside
the ticket, say so instead of widening the diff.

`npm run lint` is not in the chain yet: it joins when #16 clears `forge-scene.tsx`.
