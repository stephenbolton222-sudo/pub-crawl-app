// Runs Vitest with an upper-case Windows drive letter in the working directory.
// Shells such as Git Bash start in "c:\..." while Node resolves modules under
// "C:\...", so Vitest loads two copies of itself and every suite fails with
// "Cannot read properties of undefined (reading 'config')".
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const cwd =
  process.platform === "win32"
    ? process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase())
    : process.cwd();

const result = spawnSync(
  process.execPath,
  [join(cwd, "node_modules", "vitest", "vitest.mjs"), ...process.argv.slice(2)],
  { cwd, stdio: "inherit" },
);
process.exit(result.status ?? 1);
