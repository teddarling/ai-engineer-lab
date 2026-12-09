/**
 * Checks that every lesson end tag still works: for each l*-end tag, checks it out
 * in a temporary worktree and runs install, lint, typecheck, and tests.
 * Run it before a release. It's slow on purpose: it builds every lesson.
 *
 *   pnpm course:check            # every lesson
 *   pnpm course:check 00         # one module
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "./lib/git.ts";

const only = process.argv[2];
const tags = git("tag", "--list", "l*-end", "--sort=refname")
  .split("\n")
  .filter((t) => t && (!only || t.startsWith(`l${only}-`)));

const steps = [
  ["pnpm", "install", "--frozen-lockfile"],
  ["pnpm", "lint"],
  ["pnpm", "typecheck"],
  ["pnpm", "test"],
] as const;

const failures: string[] = [];
for (const t of tags) {
  const dir = mkdtempSync(join(tmpdir(), `course-${t}-`));
  git("worktree", "add", "--detach", dir, t);
  try {
    for (const [cmd, ...args] of steps) execFileSync(cmd, args, { cwd: dir, stdio: "inherit" });
    console.log(`✓ ${t}`);
  } catch {
    failures.push(t);
    console.error(`✗ ${t}`);
  } finally {
    git("worktree", "remove", "--force", dir);
  }
}
console.log(
  failures.length
    ? `\n${failures.length} tag(s) failed: ${failures.join(", ")}`
    : `\nAll ${tags.length} lesson tags pass.`,
);
process.exit(failures.length ? 1 : 0);
