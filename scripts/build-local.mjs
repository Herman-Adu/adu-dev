// `next build` pinned to CONTENT_SOURCE=local, whatever a copied .env.local says.
// The factory gate runs checks through a shell with no env field, and an inline
// `VAR=x cmd` does not work under Windows cmd, so the pin lives here.
//
//   npm run build:local

import { spawnSync } from "node:child_process";

const npm = process.env.npm_execpath; // set when invoked through `npm run`
const env = { ...process.env, CONTENT_SOURCE: "local" };
const res = npm
  ? spawnSync(process.execPath, [npm, "run", "build"], { stdio: "inherit", env })
  : spawnSync("npm", ["run", "build"], { stdio: "inherit", shell: true, env });
process.exit(res.status ?? 1);
