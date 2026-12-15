import { describe, expect, it } from "vitest";
import m4Max from "../../test/fixtures/profiles/m4-max.json" with { type: "json" };
import noF16 from "../../test/fixtures/profiles/no-f16.json" with { type: "json" };
import noWebgpu from "../../test/fixtures/profiles/no-webgpu.json" with { type: "json" };
import {
  DeviceFactsSchema,
  latestTrials,
  preflight,
  recommendModels,
  REGISTRY,
  toProfile,
  trialKey,
  weightsKey,
  withoutTrials,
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
    expect(gptOss?.reasons.join(" ")).toMatch(/Made for G3 machines; this one looks like G1/);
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
    const key = trialKey(gptOss.id, "webgpu", "q4f16");
    const p = profile(m4Max);
    expect(preflight(gptOss, p, { trials: { [key]: trial } })).toMatchObject({ status: "ok" });
    const failed = { ok: false as const, error: "Out of memory" };
    // Blocked, but not for good: closing other apps can be enough to make it fit.
    expect(preflight(gptOss, p, { trials: { [key]: failed } })).toMatchObject({
      status: "block",
      canTry: true,
    });
  });

  it("blocks a G3 model on a G1 device, with a reason", () => {
    const gptOss = REGISTRY.find((m) => m.family === "gpt-oss")!;
    const result = preflight(gptOss, profile(m4Max, "G1"));
    // Advice, not a lock: the browser can't see VRAM, so the learner can always try.
    expect(result).toMatchObject({ status: "block", canTry: true });
    expect(result.reasons.join(" ")).toMatch(/every lesson works on smaller models/);
  });
});

describe("what this device already knows", () => {
  const gptOss = REGISTRY.find((m) => m.family === "gpt-oss")!;
  const base = profile(m4Max);
  // Measured with gpt-oss in the cache: 10.74 GB left, less than its size.
  const short = {
    ...base,
    storage: { ...base.storage, quotaBytes: 23.43e9, usageBytes: 12.69e9 },
  };
  const cached = new Set([weightsKey(gptOss.id, "q4f16")]);
  const key = trialKey(gptOss.id, "webgpu", "q4f16");

  it("a downloaded model needs no more storage", () => {
    const fit = fitOf(recommendModels(short, REGISTRY, { cached }), gptOss.label);
    expect(fit).toMatchObject({ fit: "slow", cached: true, canTry: true });
    expect(fit?.reasons.join(" ")).toMatch(/Already downloaded/);
    expect(fit?.reasons.join(" ")).not.toMatch(/asked to confirm|This site can use/);
  });

  it("only the downloaded weights count", () => {
    const other = new Set([weightsKey(gptOss.id, "q4")]);
    expect(preflight(gptOss, short, { cached: other }).status).toBe("block");
  });

  it("a good trial stays ok after its own download used up the storage", () => {
    const trials = { [key]: { ok: true as const, tokensPerSec: 79, loadMs: 32_000 } };
    expect(preflight(gptOss, short, { cached, trials }).status).toBe("ok");
  });

  it("gives no load time when the model was already in memory", () => {
    const trials = { [key]: { ok: true as const, tokensPerSec: 79, loadMs: 0 } };
    expect(preflight(gptOss, base, { trials }).reasons.join(" ")).not.toMatch(/loading in/);
  });

  it("a slow trial warns", () => {
    const trials = { [key]: { ok: true as const, tokensPerSec: 4, loadMs: 32_000 } };
    expect(preflight(gptOss, base, { trials }).status).toBe("warn");
  });

  it("a failed trial shows in the picker, and counts only for the device it ran on", () => {
    const failed = { ok: false as const, error: "Out of memory" };
    const onGpu = recommendModels(base, REGISTRY, { trials: { [key]: failed } });
    expect(fitOf(onGpu, gptOss.label)?.fit).toBe("too-big");
    const wasm = { [trialKey(gptOss.id, "wasm", "q4f16")]: failed };
    expect(fitOf(recommendModels(base, REGISTRY, { trials: wasm }), gptOss.label)?.fit).toBe(
      "slow",
    );
  });

  it("trial rows are read newest first, and are never bench rows", () => {
    const at = { modelId: gptOss.id, device: "webgpu", dtype: "q4f16" };
    const good = { ok: true, tokensPerSec: 79, loadMs: 32_000 };
    const bench = { ...at, bench: { runs: [], medianTokensPerSec: 70 } };
    const rows = [
      { ...at, bench: { kind: "trial", outcome: good } },
      { ...at, bench: { kind: "trial", outcome: { ok: false, error: "Out of memory" } } },
      { ...at, bench: { kind: "trial", outcome: "garbage" } },
      bench,
    ];
    expect(latestTrials(rows)).toEqual({ [key]: good });
    expect(withoutTrials(rows)).toEqual([bench]);
  });
});

describe("estimates advise, they never forbid", () => {
  const gptOss = REGISTRY.find((m) => m.family === "gpt-oss")!;
  const base = profile(m4Max);
  const storage = (free: number, usageBytes = 0) => ({
    ...base,
    storage: { ...base.storage, quotaBytes: usageBytes + free, usageBytes },
  });

  // Measured in Chrome on a disk with 30 GB free: always exactly usage + 10 GiB.
  it.each([0, 12_690_355_179])("Chrome's 10 GiB report isn't a 'no' (usage %d)", (used) => {
    const result = preflight(gptOss, storage(10 * 2 ** 30, used));
    expect(result).toMatchObject({ status: "warn", canTry: true });
    expect(result.reasons.join(" ")).toMatch(/Chrome never reports more than/);
  });

  it("really short storage blocks, and can still be tried", () => {
    expect(preflight(gptOss, storage(3e9))).toMatchObject({ status: "block", canTry: true });
  });

  it("a good trial outranks the tier estimate", () => {
    const key = trialKey(gptOss.id, "webgpu", "q4f16");
    const trials = { [key]: { ok: true as const, tokensPerSec: 70, loadMs: 30_000 } };
    expect(preflight(gptOss, profile(m4Max, "G1"), { trials }).status).toBe("ok");
  });

  it("Force WASM is named as the reason, not the GPU", () => {
    const result = preflight(gptOss, { ...base, forcedWasm: true });
    expect(result.reasons.join(" ")).toMatch(/Turn off Force WASM/);
  });
});
