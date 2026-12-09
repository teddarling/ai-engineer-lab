/**
 * `pnpm run doctor`: checks that this machine is ready for the course and prints a fix
 * for each problem. The checks are pure functions in lib/doctor.ts; this file only
 * gathers the facts they need.
 *
 * Use `pnpm run doctor`. Plain `pnpm doctor` runs pnpm's own built-in checks instead.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import {
  checkChrome,
  checkHeaders,
  checkHub,
  checkLongPaths,
  checkNode,
  checkPnpm,
  chromeCandidates,
  hasFailures,
  type CheckResult,
} from "./lib/doctor.ts";

const DEV_URL = "http://localhost:5173";

/** Runs a command and returns its output, or undefined if it isn't installed or fails. */
const tryRun = (cmd: string, args: readonly string[]): string | undefined => {
  try {
    return execFileSync(cmd, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
};

/** Response headers from a URL, or undefined if nothing answers. */
const headersOf = async (url: string): Promise<Record<string, string> | undefined> => {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return Object.fromEntries(res.headers);
  } catch {
    return undefined;
  }
};

const reachable = async (url: string): Promise<boolean> => {
  try {
    return (await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(4000) })).ok;
  } catch {
    return false;
  }
};

const results: readonly CheckResult[] = [
  checkNode(process.version),
  checkPnpm(tryRun("pnpm", ["--version"])),
  checkChrome(chromeCandidates(process.platform, process.env).some((path) => existsSync(path))),
  checkHeaders(await headersOf(DEV_URL)),
  checkHub(await reachable("https://huggingface.co/api/models?limit=1")),
  checkLongPaths(process.platform, tryRun("git", ["config", "--get", "core.longpaths"])),
].filter((r): r is CheckResult => r !== undefined);

const icon = { pass: "✓", warn: "!", fail: "✗" } as const;
for (const r of results) {
  console.log(`${icon[r.status]} ${r.name}: ${r.message}`);
  if (r.fix) console.log(`    fix: ${r.fix}`);
}
console.log(`\nWhen everything passes, open ${DEV_URL}/labs/00-setup in Chrome.`);
process.exit(hasFailures(results) ? 1 : 0);
