# Rung block

The work chain runs one station per terminal session, and the person never
returns to a finished session. So every station ends by printing this block as
the last thing in its final message, real values filled in, so the next rung can
be pasted into a new terminal without a question.

```
Rungs for Issue <n>   ← next: <station>

start-work #<n>  ✔
implement #<n> in <worktree path>  ✔
make-pr from <worktree path>  ✔  (PR #<pr>)
resolve-review-suggestions #<pr> in <worktree path>  ✔  (no threads | <n> resolved)
verify <worktree path>  ✔  (pass on <short sha>)
finish-work #<n> — Run from the canonical root <repo root>, waits for Verify, merges, and tears down the worktree
```

- **Tick** (`✔`) every finished rung, this station's included, with a short note
  where there is one (PR number, thread count). Mark the first unticked rung in
  the `← next:` header.
- **Before the PR exists**, write `#<PR n>` and `(#<PR n> = PR number, known after make-pr)`.
- **Numbers**: `start-work`, `implement` and `finish-work` take the ISSUE number;
  `resolve-review-suggestions` takes the PR number.
- **Paths** are real: the worktree is the path `worktree.mjs create` printed,
  and the canonical root is `node scripts/worktree.mjs root`. Never a bare skill
  name, a `cd`, or a branch switch: the person runs everything from the
  canonical root and never switches branches.
- **A rung is ticked only when its station truly cleared.** `resolve-review-suggestions`
  with threads left open (Not relevant, Needs user) stays unticked, and the
  block reports the blocker: `finish-work` refuses unresolved threads in its
  gate 3. `verify` is ticked only after a complete pass; a fail leaves it
  unticked with the failing step named.
- Leading slashes are omitted on purpose: it is a format, not a command to run.
- **After `finish-work`** there is no block. Offer the next issue and give its
  `start-work #<n>` rung.
