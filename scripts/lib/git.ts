import { execFileSync } from "node:child_process";

/** Runs git and returns its trimmed output. Throws if git fails: that's a bug or a broken repo. */
export const git = (...args: readonly string[]): string =>
  execFileSync("git", args, { encoding: "utf8" }).trim();

/** Every local branch name. */
export const localBranches = (): readonly string[] =>
  git("branch", "--format=%(refname:short)").split("\n").filter(Boolean);

/** Prints an error and exits. Used by the runners for expected failures. */
export const exitWith = (message: string): never => {
  console.error(`✗ ${message}`);
  process.exit(1);
};
