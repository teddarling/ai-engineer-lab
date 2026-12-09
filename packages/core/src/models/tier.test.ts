import { describe, expect, it } from "vitest";
import m4Max from "../../test/fixtures/profiles/m4-max.json" with { type: "json" };
import noF16 from "../../test/fixtures/profiles/no-f16.json" with { type: "json" };
import noWebgpu from "../../test/fixtures/profiles/no-webgpu.json" with { type: "json" };
import { CapabilityProfileSchema, DeviceFactsSchema, recommendTier, toProfile } from "./index.ts";

const facts = (json: unknown) => DeviceFactsSchema.parse(json);

describe("recommendTier", () => {
  // Assessment 01.1
  it("returns W with a reason when WebGPU isn't available", () => {
    const advice = recommendTier(facts(noWebgpu));
    expect(advice.tier).toBe("W");
    expect(advice.reasons[0]).toMatch(/No WebGPU adapter/);
  });

  it("returns W when Force WASM is on, whatever the GPU", () => {
    const advice = recommendTier({ ...facts(m4Max), forcedWasm: true });
    expect(advice.tier).toBe("W");
    expect(advice.reasons[0]).toMatch(/Force WASM/);
  });

  it("returns W for a fallback adapter", () => {
    const m4 = facts(m4Max);
    expect(recommendTier({ ...m4, webgpu: { ...m4.webgpu, isFallbackAdapter: true } }).tier).toBe(
      "W",
    );
  });

  it("estimates G2 for shader-f16 plus 4 GiB buffers", () => {
    const advice = recommendTier(facts(m4Max));
    expect(advice).toMatchObject({ tier: "G2", measured: false });
  });

  it("estimates G1 without shader-f16, and says it means q4 weights", () => {
    const advice = recommendTier(facts(noF16));
    expect(advice.tier).toBe("G1");
    expect(advice.reasons.join(" ")).toMatch(/q4 weights/);
  });

  it("mentions missing WASM threads", () => {
    const m4 = facts(m4Max);
    const advice = recommendTier({ ...m4, wasm: { ...m4.wasm, threads: false } });
    expect(advice.reasons.join(" ")).toMatch(/threads are off/);
  });
});

describe("device profile JSON", () => {
  // Assessment 01.5c: what "Copy device profile" puts on the clipboard parses back.
  it("parses with CapabilityProfileSchema", () => {
    const json = JSON.stringify(toProfile(facts(m4Max)), null, 2);
    const parsed = CapabilityProfileSchema.safeParse(JSON.parse(json));
    expect(parsed.success).toBe(true);
    expect(parsed.data?.recommendedTier).toBe("G2");
  });
});
