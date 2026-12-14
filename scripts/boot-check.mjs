// Boot check: serve the production build and require a 200 from every public route,
// each carrying exactly one #main, which is also the only main landmark and is focusable
// (the skip link's target).
// A green build proves it compiles; this proves it answers. Run after `npm run build`.
//
//   node scripts/boot-check.mjs [port]      # always CONTENT_SOURCE=local

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

import { killTree, statusOf } from "./worktree/proc.mjs";

const port = Number(process.argv[2] ?? 4310);
// Case-study pages come from the local content, so a new entry is checked automatically.
const slugs = JSON.parse(
  readFileSync(new URL("../src/features/work/data/work.json", import.meta.url), "utf8"),
).map((c) => c.slug);
const ROUTES = ["/", "/work", ...slugs.map((s) => `/work/${s}`), "/services", "/platform", "/platform/app", "/contact"];
// Deliberately unknown: must 404, and the 404 must still sit inside the root layout.
const NOT_FOUND = "/__boot-check-no-such-route";

await main();

/** Problem with the skip-link target in a page's HTML, or null when it is sound. */
function landmarkProblem(html) {
  const tags = [...html.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*>/gi)].map((m) => ({ name: m[1].toLowerCase(), tag: m[0] }));
  // Count targets and landmarks separately: a stray <div id="main"> or a nested <main> must fail.
  const targets = tags.filter((t) => /\sid=(["']?)main\1[\s>/]/i.test(t.tag));
  const landmarks = tags.filter((t) => t.name === "main" || /\srole=(["']?)main\1[\s>/]/i.test(t.tag));
  if (targets.length !== 1) return `${targets.length} elements with id="main" (want exactly 1)`;
  if (landmarks.length !== 1) return `${landmarks.length} main landmarks (want exactly 1)`;
  if (targets[0] !== landmarks[0]) return `id="main" is not on the main landmark`;
  if (!/\stabindex="-1"/i.test(targets[0].tag)) return `#main is not focusable (no tabindex="-1")`;
  return null;
}

async function fetchPage(route) {
  try {
    const res = await fetch(`http://localhost:${port}${route}`, { signal: AbortSignal.timeout(5000) });
    return { status: res.status, html: await res.text() };
  } catch {
    return { status: 0, html: "" };
  }
}

async function main() {
  // Refuse before spawning: a foreign process on the port would make every probe lie.
  if ((await statusOf(port)) !== 0) {
    console.error(`boot check refused: something is already answering on :${port}. Pass a free port: node scripts/boot-check.mjs <port>`);
    process.exitCode = 2;
    return;
  }

  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32", // POSIX: its own group, so killTree reaches children
    windowsHide: true,
    env: { ...process.env, CONTENT_SOURCE: "local" },
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));

  let ready = false;
  for (let i = 0; i < 60 && !ready; i += 1) {
    ready = (await statusOf(port)) === 200;
    if (!ready) await new Promise((r) => setTimeout(r, 1000));
  }

  const failures = [];
  if (!ready) failures.push("server never answered 200 on /");
  else {
    for (const route of ROUTES) {
      const { status, html } = await fetchPage(route);
      const problem = status === 200 ? landmarkProblem(html) : `status ${status}`;
      console.log(`${problem ? "FAIL" : "ok  "} ${status} ${route}${problem ? ` (${problem})` : ""}`);
      if (problem) failures.push(`${route}: ${problem}`);
    }
    const nf = await fetchPage(NOT_FOUND);
    const nfProblem = nf.status !== 404 ? `status ${nf.status} (want 404)` : landmarkProblem(nf.html);
    console.log(`${nfProblem ? "FAIL" : "ok  "} ${nf.status} ${NOT_FOUND}${nfProblem ? ` (${nfProblem})` : ""}`);
    if (nfProblem) failures.push(`${NOT_FOUND}: ${nfProblem}`);
  }
  killTree(child.pid);

  if (failures.length) {
    console.error(`boot check failed: ${failures.join("; ")}\n--- server log ---\n${log.slice(-1500)}`);
    process.exitCode = 1;
  } else {
    console.log("boot check ok");
  }

}
