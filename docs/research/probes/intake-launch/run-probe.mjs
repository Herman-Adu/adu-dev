// Runs one `claude -p` probe in the probe project and prints only observed facts: the init
// message's tools, MCP servers and agents; the result fields; and which marker files appeared.
//   PROBE_DIR=<target>/project node run-probe.mjs <label> <prompt> [extra claude flags...]
// Env: MODEL (default haiku), SUMMARY=1 (one-line JSON), SHOW_TEXT=1 (also print the reply).
// Authentication is your normal Claude Code login. Every run caps spend at $0.30.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const probe = process.env.PROBE_DIR;
if (!probe) throw new Error("set PROBE_DIR to <target>/project (printed by setup.mjs)");
const [label, prompt, ...extra] = process.argv.slice(2);
const markers = path.join(probe, "markers");
for (const f of fs.readdirSync(markers)) fs.rmSync(path.join(markers, f));

const args = [
  "-p", "--output-format", "stream-json", "--verbose", "--model", process.env.MODEL || "haiku",
  "--max-budget-usd", "0.30", "--no-session-persistence", ...extra, "--", prompt,
];
const t0 = Date.now();
const r = spawnSync("claude", args, { cwd: probe, encoding: "utf8", timeout: 180000, maxBuffer: 64 * 1024 * 1024 });
const lines = (r.stdout ?? "").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const init = lines.find((m) => m.type === "system" && m.subtype === "init");
const result = lines.find((m) => m.type === "result");

const out = {
  label,
  exit: r.status,
  seconds: Math.round((Date.now() - t0) / 1000),
  init: init && {
    tools: (init.tools || []).join(" "),
    mcp_servers: (init.mcp_servers || []).map((s) => `${s.name}:${s.status}`).join(" | "),
    agents: (init.agents || []).join(","),
    model: init.model,
  },
  result: result && {
    subtype: result.subtype, is_error: result.is_error, result: String(result.result ?? "").slice(0, 300),
    structured_output: result.structured_output, total_cost_usd: result.total_cost_usd,
    num_turns: result.num_turns, permission_denials: (result.permission_denials || []).map((d) => d.tool_name),
  },
  markers: fs.readdirSync(markers),
  stderr: (r.stderr ?? "").trim().slice(0, 600),
  error: r.error?.message,
};
if (process.env.SUMMARY && out.init) out.init = { tools: out.init.tools, mcp_servers: out.init.mcp_servers };
console.log(JSON.stringify(out, null, process.env.SUMMARY ? 0 : 1));
if (process.env.SHOW_TEXT) console.log("TEXT:", String(result?.result));
