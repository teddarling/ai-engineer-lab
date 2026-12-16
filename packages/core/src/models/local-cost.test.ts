import { describe, expect, it } from "vitest";
import { localCost } from "./local-cost.ts";

const small = { secondsPerCase: 1, bytes: 0.5e9, loadMs: 1000 };
const big = { secondsPerCase: 0.8, bytes: 12e9, loadMs: 30_000 };

describe("localCost", () => {
  it("adds time, memory, and the share of a load", () => {
    expect(localCost(small, { time: 1, memory: 2, load: 0.1 })).toBeCloseTo(1 + 1 + 0.1);
  });

  it("changes the winner with the weights", () => {
    const timeOnly = { time: 1, memory: 0, load: 0 };
    expect(localCost(big, timeOnly)!).toBeLessThan(localCost(small, timeOnly)!);
    const loads = { time: 1, memory: 0, load: 0.1 };
    expect(localCost(big, loads)!).toBeGreaterThan(localCost(small, loads)!);
  });

  it("doesn't treat a missing measurement as free", () => {
    const unmeasured = { ...small, loadMs: null };
    expect(localCost(unmeasured, { time: 1, memory: 1, load: 0.1 })).toBeNull();
    expect(localCost(unmeasured, { time: 1, memory: 0, load: 0 })).toBe(1);
  });
});
