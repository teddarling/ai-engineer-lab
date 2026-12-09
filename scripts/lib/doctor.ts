/**
 * The checks behind `pnpm run doctor`. Each check is a pure function: facts in,
 * a CheckResult out. The runner in scripts/doctor.ts gathers the facts
 * (versions, files, HTTP headers) and prints the results.
 */

/** pass: all good. warn: works, but worth knowing. fail: fix this before you continue. */
export type CheckStatus = "pass" | "warn" | "fail";

/** What one check found, and how to fix it if something is wrong. */
export interface CheckResult {
  readonly name: string;
  readonly status: CheckStatus;
  readonly message: string;
  readonly fix?: string;
}

const pass = (name: string, message: string): CheckResult => ({ name, status: "pass", message });

/** The major version from "v24.24.0" or "12.26.0", or undefined if it isn't a version. */
export const majorOf = (version: string): number | undefined => {
  const match = /^v?(\d+)\./.exec(version.trim());
  return match ? Number(match[1]) : undefined;
};

/** The course uses Node 24 LTS (pinned in .nvmrc). */
export const checkNode = (version: string): CheckResult => {
  const major = majorOf(version);
  if (major === 24) return pass("Node", `${version} (Node 24 LTS)`);
  return {
    name: "Node",
    status: "fail",
    message: `${version} found. The course needs Node 24 LTS.`,
    fix:
      major !== undefined && major > 24
        ? "Run `nvm install && nvm use` in the repo (it reads .nvmrc). Newer Node isn't LTS and doesn't ship Corepack."
        : "Install Node 24 LTS, for example with `nvm install && nvm use` in the repo (it reads .nvmrc).",
  };
};

/** pnpm 12 comes from Corepack, pinned by `packageManager` in package.json. */
export const checkPnpm = (version: string | undefined): CheckResult => {
  if (version === undefined) {
    return {
      name: "pnpm",
      status: "fail",
      message: "pnpm isn't on your PATH.",
      fix: "Run `corepack enable pnpm`. Corepack ships with Node 24.",
    };
  }
  if (majorOf(version) === 12) return pass("pnpm", version);
  return {
    name: "pnpm",
    status: "fail",
    message: `pnpm ${version} found. The repo pins pnpm 12.`,
    fix: "Run `corepack enable pnpm`, then open a new terminal so the pinned version is used.",
  };
};

/** Where Chrome is usually installed, per platform. */
export const chromeCandidates = (
  platform: NodeJS.Platform,
  env: Readonly<Record<string, string | undefined>>,
): readonly string[] => {
  switch (platform) {
    case "darwin":
      return [
        "/Applications/Google Chrome.app",
        `${env.HOME ?? ""}/Applications/Google Chrome.app`,
      ];
    case "win32":
      return [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA]
        .filter((dir): dir is string => Boolean(dir))
        .map((dir) => `${dir}\\Google\\Chrome\\Application\\chrome.exe`);
    default:
      return [
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/opt/google/chrome/chrome",
      ];
  }
};

/** The course is built and tested in Chrome. Other browsers are best effort. */
export const checkChrome = (found: boolean): CheckResult =>
  found
    ? pass("Chrome", "Google Chrome is installed.")
    : {
        name: "Chrome",
        status: "warn",
        message:
          "Google Chrome wasn't found. The course is built for Chrome; other browsers are best effort.",
        fix: "Install Chrome from https://www.google.com/chrome/ and open the labs there.",
      };

const ISOLATION_HEADERS = {
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-embedder-policy": "require-corp",
} as const;

/**
 * The dev server must send COOP/COEP so the page is cross-origin isolated
 * (multi-threaded WASM needs it). `headers` is undefined when the server isn't running.
 */
export const checkHeaders = (
  headers: Readonly<Record<string, string>> | undefined,
): CheckResult => {
  if (headers === undefined) {
    return {
      name: "Dev server headers",
      status: "warn",
      message: "The dev server isn't running, so its headers weren't checked.",
      fix: "Start `pnpm dev` in another terminal and run `pnpm run doctor` again.",
    };
  }
  const missing = Object.entries(ISOLATION_HEADERS)
    .filter(([key, value]) => headers[key] !== value)
    .map(([key, value]) => `${key}: ${value}`);
  return missing.length === 0
    ? pass("Dev server headers", "COOP and COEP are set, so the page can be cross-origin isolated.")
    : {
        name: "Dev server headers",
        status: "fail",
        message: `Missing ${missing.join(" and ")}.`,
        fix: "Set both headers on the dev server. Lesson 00-02 adds them in apps/web/vite.config.ts.",
      };
};

/** Models download from the Hugging Face Hub in Module 01. Corporate proxies often block it. */
export const checkHub = (reachable: boolean): CheckResult =>
  reachable
    ? pass("Hugging Face Hub", "huggingface.co is reachable, so models can download in Module 01.")
    : {
        name: "Hugging Face Hub",
        status: "warn",
        message: "huggingface.co couldn't be reached. Model downloads in Module 01 will fail.",
        fix: "Check your network or proxy settings. Once a model is downloaded, the app works offline.",
      };

/** On Windows, pnpm's deep folders need long path support in Git. */
export const checkLongPaths = (
  platform: NodeJS.Platform,
  setting: string | undefined,
): CheckResult | undefined => {
  if (platform !== "win32") return undefined;
  return setting === "true"
    ? pass("Git long paths", "core.longpaths is on.")
    : {
        name: "Git long paths",
        status: "warn",
        message: "Git's core.longpaths is off. Deep pnpm paths can fail on Windows.",
        fix: "Run `git config --global core.longpaths true`.",
      };
};

/** Doctor fails if any check failed. Warnings don't fail it. */
export const hasFailures = (results: readonly CheckResult[]): boolean =>
  results.some((r) => r.status === "fail");
