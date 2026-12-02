// The app-level gate: the same steps CI runs, plus the boot check CI does not.
// Always builds with CONTENT_SOURCE=local, even if a copied .env.local says otherwise,
// so a pass proves the site works with no back end.
//
//   npm run verify

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const STEPS = [
  ["typecheck"],
  ["lint"],
  ["test"],
  ["house-rules"],
  ["skills:check"],
  ["build"],
  ["boot-check"],
];

// A rerun starts with no pass on record: a failed rerun at the same HEAD must not leave
// an earlier success standing.
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const marker = path.join(path.resolve(git("rev-parse", "--git-dir")), "verify.json");
fs.rmSync(marker, { force: true });

const npm = process.env.npm_execpath; // set when invoked through `npm run`
for (const [name] of STEPS) {
  console.log(`\n== verify: ${name} ==`);
  const res = npm
    ? spawnSync(process.execPath, [npm, "run", name], { stdio: "inherit", env: { ...process.env, CONTENT_SOURCE: "local" } })
    : spawnSync("npm", ["run", name], { stdio: "inherit", shell: true, env: { ...process.env, CONTENT_SOURCE: "local" } });
  if (res.status !== 0) {
    console.error(`\nverify FAILED at step: ${name}`);
    process.exit(res.status ?? 1);
  }
}
// Only a complete pass records the marker the rung block reads. A new commit changes
// HEAD, so the tick goes stale by itself. It lives in the worktree's git dir: never committed.
fs.writeFileSync(marker, JSON.stringify({ sha: git("rev-parse", "HEAD") }));
console.log("\nverify: all steps passed");
