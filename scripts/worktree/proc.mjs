// Process helpers shared by worktree.mjs and boot-check.mjs.

import { execFileSync } from "node:child_process";
import net from "node:net";

/** True when something answers `expect` (default 200) on http://localhost:<port><route>. */
export async function probe(port, route = "/", expect = 200) {
  try {
    const res = await fetch(`http://localhost:${port}${route}`, { signal: AbortSignal.timeout(3000) });
    return res.status === expect;
  } catch {
    return false;
  }
}

/** HTTP status, or 0 when nothing answers. */
export async function statusOf(port, route = "/") {
  try {
    return (await fetch(`http://localhost:${port}${route}`, { signal: AbortSignal.timeout(5000) })).status;
  } catch {
    return 0;
  }
}

/** True when nothing is bound to the port, whatever it would answer over HTTP. */
export function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.listen(port, () => srv.close(() => resolve(true)));
  });
}

export function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Kill a process and its children. Children must have been spawned `detached` on POSIX. */
export function killTree(pid) {
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      process.kill(-pid, "SIGTERM");
    }
  } catch {
    /* already gone */
  }
}
