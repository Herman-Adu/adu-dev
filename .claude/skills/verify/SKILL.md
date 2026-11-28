---
name: verify
description: "Run the app-level verify and boot check in a worktree: typecheck, tests, house rules, skills drift, local build, then serve it and require 200 from every route. Station 5 of the work chain."
argument-hint: "<absolute worktree path>"
disable-model-invocation: true
---

# Verify

Station 5. CI proves the PR compiles; this proves the app **answers**. It is the
same command list the CI `verify` job and the factory gate run, plus the boot
check CI does not.

```bash
cd "<worktree path>" && npm run verify
```

(One `cd` inside the one command is fine; it does not persist.) With no path,
use the current branch's worktree from `git worktree list`.

`npm run verify` = `typecheck && test && house-rules && skills:check && build &&
boot-check`. The build runs under `CONTENT_SOURCE=local`, so it must pass with no
back end. `scripts/boot-check.mjs` serves the production build on :4310 and
requires a `200` from `/`, `/work`, `/work/momo-audio`, `/services`, `/platform`
and `/contact`. It refuses a busy port rather than failing confusingly; pass a free
port as its first argument.

## Report

```
verify: pass | fail
failed step: <typecheck | test | house-rules | skills:check | build | boot-check>
output: <the failing lines, quoted>
```

Report the failing step and quote its output. Never claim a pass on a partial
run, and never skip a step to get green. Fix and re-run; if the fix is outside
the ticket, say so instead of widening the diff.

`npm run lint` is not in the chain yet: it joins when #16 clears `forge-scene.tsx`.
