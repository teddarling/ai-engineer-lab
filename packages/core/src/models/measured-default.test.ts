import { describe, expect, it } from "vitest";
import m4Max from "../../test/fixtures/profiles/m4-max.json" with { type: "json" };
import {
  DeviceFactsSchema,
  recommendModels,
  REGISTRY,
  toProfile,
  withMeasuredDefault,
  type MeasuredRow,
} from "./index.ts";

// On G3 gpt-oss is a good fit, so only the opt-in rule can keep it from being the default.
const profile = { ...toProfile(DeviceFactsSchema.parse(m4Max)), recommendedTier: "G3" as const };
const fits = recommendModels(profile);
const id = (label: string) => REGISTRY.find((m) => m.label === label)!.id;
const row = (label: string, passRate: number, medianMs: number): MeasuredRow => ({
  model: id(label),
  device: "webgpu",
  dtype: "q4f16",
  passRate,
  medianMs,
});
const defaultOf = (rows: readonly MeasuredRow[]) =>
  withMeasuredDefault(fits, rows, "webgpu").filter((f) => f.isDefault);

describe("withMeasuredDefault", () => {
  it("leaves the default alone with no runs", () => {
    expect(withMeasuredDefault(fits, [], "webgpu")).toBe(fits);
  });

  it("takes the better model over the faster one, and says why", () => {
    const [pick, ...others] = defaultOf([row("Qwen3 0.6B", 0.2, 900), row("Qwen3 4B", 0.67, 2200)]);
    expect(others).toEqual([]);
    expect(pick?.model.label).toBe("Qwen3 4B");
    expect(pick?.reasons[0]).toMatch(/67%/);
  });

  it("takes the faster one within five points, edge included", () => {
    const rows = [row("Qwen3 4B", 1, 2200), row("Qwen3 0.6B", 0.95, 900)];
    expect(defaultOf(rows)[0]?.model.label).toBe("Qwen3 0.6B");
    const outside = [row("Qwen3 4B", 1, 2200), row("Qwen3 0.6B", 0.94, 900)];
    expect(defaultOf(outside)[0]?.model.label).toBe("Qwen3 4B");
  });

  it("never picks an opt-in model, or lets it set the top", () => {
    const rows = [row("gpt-oss 20B", 1, 100), row("Qwen3 4B", 0.5, 2200)];
    expect(defaultOf(rows)[0]?.model.label).toBe("Qwen3 4B");
  });

  it("ignores other weights and other devices", () => {
    const best = row("Qwen3 4B", 1, 10);
    const rows = [
      { ...best, dtype: "fp16" },
      { ...best, device: "wasm" },
    ];
    expect(withMeasuredDefault(fits, rows, "webgpu")).toBe(fits);
  });
});
