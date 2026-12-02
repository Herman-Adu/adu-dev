// Pure and process helpers for bin/worktree. Ported from adu-dev's
// scripts/worktree/{lib,proc}.mjs; the two must not drift.
import { execFileSync } from "node:child_process";
import net from "node:net";
import path from "node:path";

export { branchFromIssue, isValidBranch } from "./conventions.ts";

/** `fix/16-forge-scene-lint` -> `fix-16-forge-scene-lint` (a safe directory name). */
export const slugOf = (branch: string) => branch.replace(/\//g, "-");

/** Worktrees live beside the repo, never inside it (a nested tree dirties the parent). */
export const worktreeDir = (root: string, branch: string) => path.join(path.dirname(root), "worktrees", slugOf(branch));

const norm = (p: string) => {
  const n = path.resolve(p);
  return process.platform === "win32" ? n.toLowerCase() : n;
};

/** True when `child` is `parent` or lives under it. */
export function isInside(child: string, parent: string): boolean {
  const rel = path.relative(norm(parent), norm(child));
  // ".." is the parent; a child may legitimately be named "..cache"
  const escapes = rel === ".." || rel.startsWith(`..${path.sep}`);
  return rel === "" || (!escapes && !path.isAbsolute(rel));
}

export interface Tree {
  path: string;
  branch: string | null;
}

/** `git worktree list --porcelain` -> trees */
export function parseWorktrees(text: string): Tree[] {
  const out: Tree[] = [];
  let cur: Tree | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("worktree ")) {
      cur = { path: line.slice(9), branch: null };
      out.push(cur);
    } else if (cur && line.startsWith("branch ")) {
      cur.branch = line.slice(7).replace(/^refs\/heads\//, "");
    }
  }
  return out;
}

/** Why a candidate worktree path is unacceptable, or null. */
export function nestingProblem(target: string, worktrees: Tree[]): string | null {
  for (const w of worktrees) {
    if (isInside(target, w.path)) return `${target} falls under existing worktree ${w.path}`;
  }
  return null;
}

/** True when something answers `expect` on http://localhost:<port><route>. */
export async function probe(port: number, route = "/", expect = 200): Promise<boolean> {
  try {
    const res = await fetch(`http://localhost:${port}${route}`, { signal: AbortSignal.timeout(3000) });
    return res.status === expect;
  } catch {
    return false;
  }
}

/** True when nothing is bound to the port, whatever it would answer over HTTP. */
export function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.listen(port, () => srv.close(() => resolve(true)));
  });
}

export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Kill a process and its children. Children must have been spawned `detached` on POSIX. */
export function killTree(pid: number): void {
  try {
    if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
    else {
      try {
        process.kill(-pid, "SIGTERM");
      } catch {
        process.kill(pid, "SIGTERM"); // not a group leader (an orphan found by port)
      }
    }
  } catch {
    /* already gone */
  }
}

// ---- Freeing a dev-server port (issue #82) ----------------------------------------------


type ProcTable = Map<number, { ppid: number; cmd: string }>;
type Chain = { pid: number; cmd: string }[];
export type Holder = { pid: number; cmd: string; chain: Chain };
type PortDeps = { table?: ProcTable; listeners?: number[] };

// Windows and macOS compare paths without case; Linux does. Folding case on Linux would let
// `/Home/x` authorise a kill of `/home/x`.
const foldsCase = process.platform === "win32" || process.platform === "darwin";
const normPath = (p: string, fold: boolean) => {
  const q = p.replace(/\\/g, "/");
  return fold ? q.toLowerCase() : q;
};

/**
 * True when `cmd` names `dir` as a complete path: the match starts at an argument boundary
 * (start, whitespace, quote, `=`) and ends at one (end, `/`, whitespace, quote). So neither
 * `/backup/<dir>` nor `<dir>+other` nor `<dir>-b` counts. It authorises killing, so it is strict.
 */
export function mentionsDir(cmd: string, dir: string, fold = foldsCase): boolean {
  const c = normPath(cmd, fold);
  const d = normPath(dir, fold).replace(/\/+$/, "");
  if (!d) return false;
  for (let at = c.indexOf(d); at >= 0; at = c.indexOf(d, at + 1)) {
    const before = c[at - 1];
    const after = c[at + d.length];
    if (!((before === undefined || /[\s"'=]/.test(before)) && (after === undefined || /[\s"'/]/.test(after)))) continue;
    // Whitespace inside an open quote means the path goes on (`"<dir> other/x"`): ambiguous, so refuse.
    if (after !== undefined && /\s/.test(after) && insideQuote(c, at + d.length)) continue;
    return true;
  }
  return false;
}

/** True when index `upto` of `s` falls inside a quoted argument. A stray apostrophe flips this
 * the wrong way, which only ever refuses a kill. */
function insideQuote(s: string, upto: number): boolean {
  let quote: string | null = null;
  for (let i = 0; i < upto; i += 1) {
    if (quote) {
      if (s[i] === quote) quote = null;
    } else if (s[i] === '"' || s[i] === "'") quote = s[i] ?? null;
  }
  return quote !== null;
}

/** `pid` and everything beneath it (a spawned `npm run dev` has the real server as a child). */
export function descendantsOf(pid: number, table: ProcTable): number[] {
  const out = [pid];
  for (let i = 0; i < out.length; i += 1) {
    for (const [p, v] of table) if (v.ppid === out[i] && !out.includes(p)) out.push(p);
  }
  return out;
}

/** True when `pid`, or a process beneath it, has `dir` in its command line: the recorded pid is
 * still this worktree's server and not a recycled number. An unreadable table says no. */
export function ownsPid(pid: number, dir: string, table: ProcTable = processTable()): boolean {
  return table.has(pid) && descendantsOf(pid, table).some((p) => mentionsDir(table.get(p)?.cmd ?? "", dir));
}

/** Pids in LISTEN state on `port`, from `netstat -ano` output. */
export function parseListeners(netstat: string, port: number): number[] {
  const pids = new Set<number>();
  for (const line of netstat.split(/\r?\n/)) {
    const f = line.trim().split(/\s+/);
    if (f.length < 5 || !/^TCP/i.test(f[0]) || !/^LISTEN/i.test(f[3])) continue;
    if (f[1].endsWith(`:${port}`)) pids.add(Number(f[4]));
  }
  return [...pids].filter((n) => n > 0);
}

/** Map pid -> { ppid, cmd } for every process. Empty when the table cannot be read. */
export function processTable(): ProcTable {
  const table: ProcTable = new Map();
  try {
    if (process.platform === "win32") {
      const out = execFileSync(
        "powershell",
        ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 },
      );
      for (const p of ([] as { ProcessId: number; ParentProcessId: number; CommandLine: string | null }[]).concat(JSON.parse(out))) table.set(p.ProcessId, { ppid: p.ParentProcessId, cmd: p.CommandLine ?? "" });
    } else {
      const out = execFileSync("ps", ["-eo", "pid=,ppid=,args="], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      for (const line of out.split("\n")) {
        const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
        if (m) table.set(Number(m[1]), { ppid: Number(m[2]), cmd: m[3] });
      }
    }
  } catch {
    /* unreadable: callers treat an unknown holder as foreign, which is the safe side */
  }
  return table;
}

/** Pids listening on `port`. */
export function listenersOn(port: number): number[] {
  try {
    if (process.platform === "win32") {
      return parseListeners(execFileSync("netstat", ["-ano", "-p", "tcp"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }), port);
    }
    const out = execFileSync("lsof", ["-t", `-iTCP:${port}`, "-sTCP:LISTEN"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return out.split("\n").map(Number).filter((n) => n > 0);
  } catch {
    return [];
  }
}

/** The pid and its ancestors (nearest first, capped), as { pid, cmd }. A server's own
 * command line often lacks the path (`next-server`), so an ancestor's can identify it. */
export function chainOf(pid: number, table: ProcTable, depth = 6): Chain {
  const chain: Chain = [];
  const seen = new Set<number>();
  for (let p: number | undefined = pid; p && table.has(p) && !seen.has(p) && chain.length < depth; p = table.get(p)?.ppid) {
    seen.add(p);
    chain.push({ pid: p, cmd: table.get(p)?.cmd ?? "" });
  }
  return chain;
}

/** Which of `dirs` a process chain belongs to (the longest match), or null. */
export function ownerOf(chain: Chain, dirs: string[]): string | null {
  const hits = dirs.filter((d) => chain.some((c) => mentionsDir(c.cmd, d)));
  return hits.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** Who holds `port`: { pid, cmd, chain } for each listener. */
export function holdersOf(port: number, { table = processTable(), listeners = listenersOn(port) }: PortDeps = {}): Holder[] {
  return listeners.map((pid) => ({ pid, cmd: table.get(pid)?.cmd ?? "(unknown)", chain: chainOf(pid, table) }));
}

/** Poll until nothing is bound to `port`, or `timeoutMs` passes. */
export async function waitPortFree(port: number, timeoutMs = 10000, intervalMs = 250): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    if (await isPortFree(port)) return true;
    if (Date.now() >= end) return false;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

/** Pids listening on `port` that belong to `dir` now. Capture these before killing the launcher:
 * a listener whose own command line lacks the path loses its path-bearing ancestor with it. */
export function ownedListeners(port: number, dir: string, deps?: PortDeps): number[] {
  return holdersOf(port, deps).filter((h) => h.chain.some((c) => mentionsDir(c.cmd, dir))).map((h) => h.pid);
}

/**
 * Free `port` of whatever belongs to the worktree `dir`. Kills a listener only when it, or an
 * ancestor, has `dir` in its command line, or it is in `also` (captured as owned before its
 * launcher died); anything else is returned as `foreign` and left alone.
 * Returns { killed: pids, foreign: holders, free: boolean }.
 */
export async function freePort(
  port: number,
  dir: string,
  { timeoutMs = 10000, kill = killTree, also = [], ...deps }: PortDeps & { timeoutMs?: number; kill?: (pid: number) => void; also?: number[] } = {},
): Promise<{ killed: number[]; foreign: Holder[]; free: boolean }> {
  const killed: number[] = [];
  for (const h of holdersOf(port, deps)) {
    if (!also.includes(h.pid) && !h.chain.some((c) => mentionsDir(c.cmd, dir))) continue;
    kill(h.pid);
    killed.push(h.pid);
  }
  const free = await waitPortFree(port, timeoutMs);
  const foreign = free ? [] : holdersOf(port, deps);
  return { killed, foreign, free };
}
