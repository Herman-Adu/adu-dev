// Merge gate: has Copilot reviewed the head sha about to merge? Pure, no I/O.
// GitHub cannot enforce this (the ruleset's copilot_code_review rule only
// triggers reviews), so finish-work calls `worktree.mjs gate <pr>` and merges
// only on exit 0. Fails closed: anything missing or ambiguous is a refusal.

export const COPILOT = "copilot-pull-request-reviewer[bot]";

const submittedByCopilot = (reviews) =>
  (reviews ?? []).filter((r) => r?.user?.login === COPILOT && r.state !== "PENDING");

/**
 * @param {{ reviews: object[], head: string, headParents?: string[] }} input
 *   reviews: REST `pulls/<n>/reviews`; headParents: parents of the head commit.
 * @returns {{ ok: boolean, waived?: boolean, reason: string }}
 */
export function copilotReviewVerdict({ reviews, head, headParents = [] }) {
  if (!head) return { ok: false, reason: "no head sha to check" };
  const mine = submittedByCopilot(reviews);
  if (mine.some((r) => r.commit_id === head)) return { ok: true, reason: `Copilot reviewed ${head}` };

  // Waiver (decided 2026-12-01): a head that only merges main (update-branch)
  // is never re-reviewed. Accept it only when its first parent, the branch
  // tip before the merge, carries a Copilot review.
  if (headParents.length > 1 && mine.some((r) => r.commit_id === headParents[0])) {
    return { ok: true, waived: true, reason: `${head} only merges main; Copilot reviewed ${headParents[0]}` };
  }

  if (mine.length === 0) return { ok: false, reason: `no Copilot review on the PR; head is ${head}` };
  const seen = [...new Set(mine.map((r) => r.commit_id))].join(", ");
  return { ok: false, reason: `Copilot reviewed older commits (${seen}), not head ${head}` };
}
