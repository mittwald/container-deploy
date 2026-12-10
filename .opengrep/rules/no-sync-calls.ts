// Test cases for no-sync-calls.yaml, checked with `opengrep test .opengrep/rules/`.

import { execSync, spawn } from "child_process";
import * as childProcess from "child_process";
import fs from "fs";

async function examples() {
  // ruleid: no-sync-calls
  execSync("docker --version");

  // ruleid: no-sync-calls
  childProcess.spawnSync("docker", ["--version"]);

  // ruleid: no-sync-calls
  const content = fs.readFileSync("package.json", "utf-8");

  // ok: no-sync-calls
  spawn("docker", ["--version"]);

  // ok: no-sync-calls
  await fs.promises.readFile("package.json", "utf-8");

  // ok: no-sync-calls
  syncRegistry();

  // ok: no-sync-calls
  await runAsync();
}
