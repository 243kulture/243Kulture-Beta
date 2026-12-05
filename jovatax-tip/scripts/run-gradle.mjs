#!/usr/bin/env node
/**
 * Cross-platform Gradle wrapper invoker (gradlew / gradlew.bat).
 * Usage: node scripts/run-gradle.mjs assembleRelease
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error("Usage: node scripts/run-gradle.mjs <gradle-task> [...]");
  process.exit(2);
}

const androidDir = join(dirname(fileURLToPath(import.meta.url)), "..", "android");
const cmd = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
const result = spawnSync(cmd, args, {
  cwd: androidDir,
  stdio: "inherit",
  shell: true,
  env: process.env,
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
