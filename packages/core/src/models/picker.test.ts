import { describe, expect, it } from "vitest";
import m4Max from "../../test/fixtures/profiles/m4-max.json" with { type: "json" };
import noF16 from "../../test/fixtures/profiles/no-f16.json" with { type: "json" };
import noWebgpu from "../../test/fixtures/profiles/no-webgpu.json" with { type: "json" };
import {
  DeviceFactsSchema,
  preflight,
  recommendModels,
  REGISTRY,
  toProfile,
  type CapabilityProfile,
} from "./index.ts";

const profile = (json: unknown, tier?: CapabilityProfile["recommendedTier"]): CapabilityProfile => {
  const p = toProfile(DeviceFactsSchema.parse(json));
  return tier ? { ...p, recommendedTier: tier } : p;
};
const fitOf = (fits: ReturnType<typeof recommendModels>, label: string) =>
  fits.find((f) => f.model.label === label);

describe("recommendModels", () => {
  // Assessment 04.1
  it("marks the G3 model too big on a G1 device, with a reason", () => {
    const gptOss = fitOf(recommendModels(profile(m4Max, "G1")), "gpt-oss 20B");
    expect(gptOss?.fit).toBe("too-big");
    expect(gptOss?.reasons.join(" ")).toMatch(/Needs a G3 machine; this one is G1/);
  });

  it("calls the G3 model slow on an estimated G2, because only a trial load can tell", () => {
    const gptOss = fitOf(recommendModels(profile(m4Max)), "gpt-oss 20B");
    expect(gptOss?.fit).toBe("slow");
    expect(gptOss?.reasons.join(" ")).toMatch(/only a trial load/);
  });

  // Assessment 04.2
  it("picks q4 over q4f16 without shader-f16, says so, and rules out q4f16-only exports", () => {
    const fits = recommendModels(profile(noF16));
    const qwen = fitOf(fits, "Qwen3 0.6B");
    expect(qwen).toMatchObject({ dtype: "q4", fit: "good" });
    expect(qwen?.reasons.join(" ")).toMatch(/No shader-f16 here/);
    expect(fitOf(fits, "Qwen3 4B")).toMatchObject({ fit: "too-big", dtype: null });
  });

  // Assessment 04.3
  it("never makes an opt-in model the default", () => {
    for (const p of [profile(m4Max), profile(m4Max, "G3"), profile(noF16), profile(noWebgpu)]) {
      const fits = recommendModels(p);
      expect(fits.filter((f) => f.isDefault).length).toBeLessThanOrEqual(1);
      expect(fits.find((f) => f.isDefault)?.model.optIn).not.toBe(true);
    }
    // Even on a G3 machine, where gpt-oss fits well, the default stays the starter model.
    expect(recommendModels(profile(m4Max, "G3")).find((f) => f.isDefault)?.model.label).toBe(
      "Qwen3 0.6B",
    );
  });

  it("marks a model too big when this site can't store it", () => {
    const p = profile(m4Max);
    const tiny = { ...p, storage: { ...p.storage, quotaBytes: 1_000_000_000, usageBytes: 0 } };
    const llama3b = fitOf(recommendModels(tiny), "Llama 3.2 3B Instruct");
    expect(llama3b?.fit).toBe("too-big");
    expect(llama3b?.reasons.join(" ")).toMatch(/This site can use/);
  });
});

describe("preflight", () => {
  // Assessment 04.7
  it("blocks when the model is bigger than this site's remaining storage", () => {
    const p = profile(m4Max, "G3");
    const full = { ...p, storage: { ...p.storage, quotaBytes: 20e9, usageBytes: 10e9 } };
    const gptOss = REGISTRY.find((m) => m.family === "gpt-oss");
    const result = preflight(gptOss!, full);
    expect(result.status).toBe("block");
    expect(result.reasons.join(" ")).toMatch(/This site can use 10\.00 GB more/);
  });

  it("warns for G3 on an estimated tier, then says ok once a trial load measured it", () => {
    const gptOss = REGISTRY.find((m) => m.family === "gpt-oss")!;
    expect(preflight(gptOss, profile(m4Max)).status).toBe("warn");
    const trial = { ok: true as const, tokensPerSec: 62, loadMs: 35_000 };
    expect(preflight(gptOss, profile(m4Max), trial)).toMatchObject({ status: "ok" });
    expect(preflight(gptOss, profile(m4Max), { ok: false, error: "Out of memory" }).status).toBe(
      "block",
    );
  });

  it("blocks a G3 model on a G1 device, with a reason", () => {
    const gptOss = REGISTRY.find((m) => m.family === "gpt-oss")!;
    expect(preflight(gptOss, profile(m4Max, "G1"))).toMatchObject({ status: "block" });
  });
});
