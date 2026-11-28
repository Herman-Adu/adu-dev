// Boot check: serve the production build and require a 200 from every public route.
// A green build proves it compiles; this proves it answers. Run after `npm run build`.
//
//   CONTENT_SOURCE=local node scripts/boot-check.mjs [port]

import { spawn, execFileSync } from "node:child_process";

const port = Number(process.argv[2] ?? 4310);
const ROUTES = ["/", "/work", "/work/momo-audio", "/services", "/platform", "/contact"];

const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
  env: { ...process.env, CONTENT_SOURCE: process.env.CONTENT_SOURCE ?? "local" },
});
let log = "";
child.stdout.on("data", (d) => (log += d));
child.stderr.on("data", (d) => (log += d));

function stop() {
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else child.kill("SIGTERM");
  } catch {
    /* already gone */
  }
}

let lastErr = "";
const status = async (route) => {
  try {
    return (await fetch(`http://localhost:${port}${route}`, { signal: AbortSignal.timeout(5000) })).status;
  } catch (e) {
    lastErr = String(e.cause?.code ?? e.message);
    return 0;
  }
};

if ((await status("/")) !== 0) {
  stop();
  console.error(`boot check refused: something is already answering on :${port}. Pass a free port: node scripts/boot-check.mjs <port>`);
  process.exit(2);
}

let ready = false;
for (let i = 0; i < 60 && !ready; i += 1) {
  ready = (await status("/")) === 200;
  if (!ready) await new Promise((r) => setTimeout(r, 1000));
}

const failures = [];
if (!ready) failures.push(`server never answered 200 on / (${lastErr})`);
else {
  for (const route of ROUTES) {
    const s = await status(route);
    console.log(`${s === 200 ? "ok  " : "FAIL"} ${s} ${route}`);
    if (s !== 200) failures.push(`${route} -> ${s}`);
  }
}
stop();
if (failures.length) {
  console.error(`boot check failed: ${failures.join("; ")}\n--- server log ---\n${log.slice(-1500)}`);
  process.exit(1);
}
console.log("boot check ok");
