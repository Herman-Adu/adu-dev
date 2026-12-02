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
console.log("\nverify: all steps passed");
