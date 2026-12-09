import { describe, expect, it } from "vitest";
import {
  checkChrome,
  checkHeaders,
  checkLongPaths,
  checkNode,
  checkPnpm,
  chromeCandidates,
  hasFailures,
  majorOf,
} from "./doctor.ts";

describe("majorOf", () => {
  it("reads the major version", () => {
    expect(majorOf("v24.24.0")).toBe(24);
    expect(majorOf("12.26.0")).toBe(12);
    expect(majorOf("not a version")).toBeUndefined();
  });
});

describe("checkNode", () => {
  it("passes on Node 24", () => {
    expect(checkNode("v24.24.0").status).toBe("pass");
  });
  it("fails on Node 25 with a fix", () => {
    const r = checkNode("v25.8.1");
    expect(r.status).toBe("fail");
    expect(r.fix).toContain("nvm");
  });
  it("fails on old Node with a fix", () => {
    expect(checkNode("v20.19.0").fix).toBeDefined();
  });
});

describe("checkPnpm", () => {
  it("passes on pnpm 12", () => {
    expect(checkPnpm("12.26.0").status).toBe("pass");
  });
  it("fails when pnpm is missing or old, and says to use Corepack", () => {
    expect(checkPnpm(undefined).fix).toContain("corepack");
    expect(checkPnpm("10.32.1").status).toBe("fail");
  });
});

describe("checkChrome", () => {
  it("warns (not fails) when Chrome is missing", () => {
    expect(checkChrome(false).status).toBe("warn");
  });
  it("knows where Chrome lives on each platform", () => {
    expect(chromeCandidates("darwin", { HOME: "/Users/a" })).toContain(
      "/Applications/Google Chrome.app",
    );
    expect(chromeCandidates("win32", { LOCALAPPDATA: "C:\\Users\\a\\AppData\\Local" })).toEqual([
      "C:\\Users\\a\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe",
    ]);
  });
});

describe("checkHeaders", () => {
  it("warns when the dev server isn't running", () => {
    expect(checkHeaders(undefined).status).toBe("warn");
  });
  it("fails with a fix when COEP is missing", () => {
    const r = checkHeaders({ "cross-origin-opener-policy": "same-origin" });
    expect(r.status).toBe("fail");
    expect(r.message).toContain("cross-origin-embedder-policy");
    expect(r.fix).toBeDefined();
  });
  it("passes with both headers", () => {
    const r = checkHeaders({
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-embedder-policy": "require-corp",
    });
    expect(r.status).toBe("pass");
  });
});

describe("checkLongPaths", () => {
  it("only applies on Windows", () => {
    expect(checkLongPaths("darwin", undefined)).toBeUndefined();
    expect(checkLongPaths("win32", undefined)?.status).toBe("warn");
  });
});

describe("hasFailures", () => {
  it("ignores warnings", () => {
    expect(hasFailures([checkChrome(false)])).toBe(false);
    expect(hasFailures([checkNode("v25.0.0")])).toBe(true);
  });
});
