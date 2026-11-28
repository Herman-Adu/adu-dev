// Boot check: serve the production build and require a 200 from every public route.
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
const ROUTES = ["/", "/work", ...slugs.map((s) => `/work/${s}`), "/services", "/platform", "/contact"];

await main();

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
      const s = await statusOf(port, route);
      console.log(`${s === 200 ? "ok  " : "FAIL"} ${s} ${route}`);
      if (s !== 200) failures.push(`${route} -> ${s}`);
    }
  }
  killTree(child.pid);

  if (failures.length) {
    console.error(`boot check failed: ${failures.join("; ")}\n--- server log ---\n${log.slice(-1500)}`);
    process.exitCode = 1;
  } else {
    console.log("boot check ok");
  }

}
