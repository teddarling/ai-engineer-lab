import { describe, expect, it } from "vitest";
import { fitsContext } from "./budget.ts";
import { promptOverhead } from "./overhead.ts";

describe("fitsContext", () => {
  // Assessment 02.1
  it("rejects prompt + max_new_tokens over the context length", () => {
    const result = fitsContext(3900, 4096, 256);
    expect(result.ok).toBe(false);
    expect(result.ok || result.error.message).toMatch(/3900 tokens.*256.*4096/);
  });

  it("accepts an exact fit, with no spare tokens", () => {
    expect(fitsContext(3840, 4096, 256)).toEqual({ ok: true, value: { spareTokens: 0 } });
  });
});

describe("promptOverhead", () => {
  // Assessment 02.5c (first half)
  it("is total minus content tokens", () => {
    expect(promptOverhead({ totalInputTokens: 110, contentTokens: 40 })).toEqual({
      overheadTokens: 70,
      overheadPct: (70 / 110) * 100,
    });
  });

  it("is never negative", () => {
    expect(promptOverhead({ totalInputTokens: 5, contentTokens: 9 }).overheadTokens).toBe(0);
    expect(promptOverhead({ totalInputTokens: 0, contentTokens: 0 }).overheadPct).toBe(0);
  });
});
