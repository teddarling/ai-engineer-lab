import { describe, expect, it } from "vitest";
import { canDownload, findModel, modelPack, REGISTRY, type ModelEntry } from "./index.ts";

const qwen = findModel("onnx-community/Qwen3-0.6B-ONNX") as ModelEntry;
const size = qwen.dtypes.q4f16 ?? 0;

describe("canDownload", () => {
  it("needs no room for weights that are already downloaded", () => {
    const full = { quotaBytes: 1, usageBytes: 1 };
    expect(canDownload(qwen, "q4f16", full, true).ok).toBe(true);
  });

  // Assessment 01.4
  it("refuses when free quota is under size × 1.2, with a readable reason", () => {
    const result = canDownload(qwen, "q4f16", { quotaBytes: size * 1.1, usageBytes: 0 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("no_space");
    expect(result.error.message).toMatch(/needs 0\.57 GB/);
  });

  it("counts what the site already uses", () => {
    const storage = { quotaBytes: size * 2, usageBytes: size };
    expect(canDownload(qwen, "q4f16", storage).ok).toBe(false);
  });

  it("allows it when there's room, and returns the size", () => {
    const result = canDownload(qwen, "q4f16", { quotaBytes: size * 1.3, usageBytes: 0 });
    expect(result).toEqual({ ok: true, value: { bytes: size } });
  });

  it("doesn't refuse on Chrome's 10 GiB report, which says nothing about the real room", () => {
    const big = { ...qwen, dtypes: { q4f16: 12_624_046_638 } };
    const reported = { quotaBytes: 10 * 2 ** 30, usageBytes: 0 };
    expect(canDownload(big, "q4f16", reported).ok).toBe(true);
  });

  it("refuses a dtype the model doesn't ship", () => {
    const result = canDownload(qwen, "fp32", { quotaBytes: 1e12, usageBytes: 0 });
    expect(result.ok || result.error.code).toBe("no_dtype");
  });
});

describe("modelPack", () => {
  // Assessment 01.5b: the totals match the registry sizes for each tier.
  it.each(["W", "G1", "G2", "G3"] as const)("totals the registry sizes at %s", (tier) => {
    const pack = modelPack(tier, REGISTRY, () => "q4f16");
    const expected = pack.models.reduce(
      (sum, m) => sum + (findModel(m.id)?.dtypes[m.dtype] ?? NaN),
      0,
    );
    expect(pack.totalBytes).toBe(expected);
  });

  it("only includes models in the pack that the tier meets", () => {
    // W is the reference mode: only the small speech model is in its pack.
    expect(modelPack("W", REGISTRY, () => "q4").models.map((m) => m.id)).toEqual([
      "onnx-community/whisper-base",
    ]);
    const ids = modelPack("G1", REGISTRY, () => "q4").models.map((m) => m.id);
    expect(ids).toContain("onnx-community/Qwen3-0.6B-ONNX");
    expect(ids).not.toContain("onnx-community/Llama-3.2-1B-Instruct-ONNX"); // not in the pack yet
  });

  it("uses the dtype picked for each model", () => {
    const pack = modelPack("G1", REGISTRY, () => "q4");
    expect(pack.models.every((m) => m.dtype === "q4")).toBe(true);
  });
});
