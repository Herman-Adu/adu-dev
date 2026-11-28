#!/usr/bin/env node
// Worktree tool for the start-work / finish-work stations. Node, no deps.
//
//   node scripts/worktree.mjs root
//   node scripts/worktree.mjs name <issue-number>        prints the branch for an issue
//   node scripts/worktree.mjs create <branch> [base]     last stdout line = absolute path
//   node scripts/worktree.mjs dev start|stop <worktree> [--port N]
//   node scripts/worktree.mjs cleanup <branch>
//
// Worktrees are cut from origin/<base>, live in <repo-parent>/worktrees/, and are
// never nested. Cleanup refuses to run from inside the tree it removes.

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { branchFromIssue, isInside, isValidBranch, nestingProblem, parseWorktrees, worktreeDir } from "./worktree/lib.mjs";

const git = (args, cwd) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function canonicalRoot() {
  const common = path.resolve(git(["rev-parse", "--git-common-dir"]));
  return path.basename(common) === ".git" ? path.dirname(common) : common;
}

const loadConfig = (root) =>
  JSON.parse(fs.readFileSync(path.join(root, "worktree.config.json"), "utf8"));

const listTrees = (root) => parseWorktrees(git(["worktree", "list", "--porcelain"], root));

function die(msg, code = 1) {
  console.error(`worktree: ${msg}`);
  process.exit(code);
}

function name(issue) {
  if (!/^[0-9]+$/.test(issue ?? "")) die("usage: name <issue-number>", 2);
  const out = execFileSync("gh", ["api", `repos/{owner}/{repo}/issues/${issue}`], { encoding: "utf8", cwd: canonicalRoot() });
  const i = JSON.parse(out);
  if (i.pull_request) die(`#${issue} is a pull request, not an issue`);
  console.log(branchFromIssue({ number: i.number, title: i.title, labels: i.labels }));
}

function create(branch, baseArg) {
  if (!branch) die("usage: create <branch> [base]", 2);
  if (!isValidBranch(branch)) die(`"${branch}" does not match <type>/<issue>-<slug>`, 2);
  const root = canonicalRoot();
  const cfg = loadConfig(root);
  const base = baseArg ?? cfg.base ?? "main";
  const dir = worktreeDir(root, branch);

  const trees = listTrees(root);
  const nest = nestingProblem(dir, trees);
  if (nest) die(`refusing to nest: ${nest}`);
  if (trees.some((t) => t.branch === branch)) die(`branch ${branch} already has a worktree`);
  if (fs.existsSync(dir)) die(`${dir} already exists`);

  git(["fetch", "origin", base], root);
  // Cut from origin/<base>, not the local branch: a stale local main must not matter.
  git(["worktree", "add", "-b", branch, dir, `origin/${base}`], root);
  console.error(`worktree: created ${dir} from origin/${base}`);

  for (const rel of cfg.copy ?? []) {
    const src = path.join(root, rel);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(dir, rel));
      console.error(`worktree: copied ${rel}`);
    }
  }
  for (const [cmd, ...args] of cfg.postSetup ?? []) {
    console.error(`worktree: ${[cmd, ...args].join(" ")}`);
    execFileSync(cmd, args, { cwd: dir, stdio: ["ignore", 2, 2], shell: process.platform === "win32" });
  }
  console.log(dir);
}

const PID_FILE = ".dev-server.json";
const LOG_FILE = ".dev-server.log";

async function probe(port, health, expect) {
  try {
    const res = await fetch(`http://localhost:${port}${health}`, { signal: AbortSignal.timeout(3000) });
    return res.status === expect;
  } catch {
    return false;
  }
}

function killTree(pid) {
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

/** Exit 0 up, 3 port belongs to someone else, 1 started but unhealthy. */
async function dev(action, dirArg, ...flags) {
  if (!dirArg) die("usage: dev start|stop <worktree> [--port N]", 2);
  const dir = path.resolve(dirArg);
  const { devServer: cfgServer } = loadConfig(canonicalRoot());
  const pi = flags.indexOf("--port");
  const port = pi >= 0 ? Number(flags[pi + 1]) : cfgServer.port;
  if (!Number.isInteger(port) || port < 1024) die("--port needs an integer >= 1024", 2);
  const s = { ...cfgServer, port };
  const pidFile = path.join(dir, PID_FILE);
  const mine = fs.existsSync(pidFile) ? JSON.parse(fs.readFileSync(pidFile, "utf8")) : null;

  if (action === "stop") {
    if (mine) killTree(mine.pid);
    fs.rmSync(pidFile, { force: true });
    console.error(`worktree: dev server stopped for ${dir}`);
    return;
  }
  if (action !== "start") die("usage: dev start|stop <worktree>", 2);

  const up = await probe(s.port, s.health, s.expect);
  if (up && mine) return console.log(`up: http://localhost:${s.port} (already running for this worktree)`);
  if (up) {
    console.error(`worktree: port ${s.port} is answering, and it is not this worktree's server. Stop it, or pass --port N`);
    process.exitCode = 3; // not process.exit: it races pending fetches on Windows (libuv assertion)
    return;
  }

  const log = fs.openSync(path.join(dir, LOG_FILE), "w");
  const [cmd, ...baseArgs] = s.command;
  const args = port === cfgServer.port ? baseArgs : [...baseArgs, "--", "-p", String(port)];
  const child = spawn(cmd, args, {
    cwd: dir, detached: true, stdio: ["ignore", log, log],
    shell: process.platform === "win32", windowsHide: true,
  });
  child.unref();
  fs.writeFileSync(pidFile, JSON.stringify({ pid: child.pid, port: s.port }));

  // Gate on the response code, not the port: a listening socket proves nothing.
  for (let i = 0; i < 60; i += 1) {
    if (await probe(s.port, s.health, s.expect)) return console.log(`up: http://localhost:${s.port}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.error(`worktree: started but not answering ${s.expect} on :${s.port}; see ${path.join(dir, LOG_FILE)}`);
  process.exitCode = 1;
}

async function cleanup(branch) {
  if (!branch) die("usage: cleanup <branch>", 2);
  const root = canonicalRoot();
  const tree = listTrees(root).find((t) => t.branch === branch);
  if (!tree) die(`no worktree has branch ${branch}`);
  // The refusal is the point: removing the directory the session stands in half-removes it.
  if (isInside(process.cwd(), tree.path)) {
    die(`cwd ${process.cwd()} is inside ${tree.path}. Run from the main checkout: ${root}`, 4);
  }
  await dev("stop", tree.path);
  fs.rmSync(path.join(tree.path, LOG_FILE), { force: true }); // our own state must not block removal
  git(["worktree", "remove", tree.path], root); // no --force: a dirty tree is refused, not destroyed
  git(["worktree", "prune"], root);
  console.error(`worktree: removed ${tree.path}`);
  try {
    git(["branch", "-d", branch], root);
    console.error(`worktree: deleted local branch ${branch}`);
  } catch (e) {
    console.error(`worktree: kept local branch ${branch} (${String(e.stderr ?? e.message).trim()})`);
  }
  try {
    git(["fetch", "--prune", "origin"], root);
  } catch {
    /* offline is fine */
  }
}

const [cmd, ...rest] = process.argv.slice(2);
try {
  if (cmd === "root") console.log(canonicalRoot());
  else if (cmd === "name") name(...rest);
  else if (cmd === "create") create(...rest);
  else if (cmd === "dev") await dev(...rest);
  else if (cmd === "cleanup") await cleanup(...rest);
  else die("usage: root | name <issue> | create <branch> [base] | dev start|stop <worktree> | cleanup <branch>", 2);
} catch (e) {
  die(String(e.stderr ?? e.message ?? e).trim());
}
