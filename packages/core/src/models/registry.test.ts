import { describe, expect, it } from "vitest";
import { ModelEntrySchema, REGISTRY, TierSchema } from "./index.ts";

// Assessment 01.3: every registry entry parses, and every dtype has a byte size.
describe("model registry", () => {
  it("every entry parses, with a valid minTier", () => {
    for (const entry of REGISTRY) {
      expect(ModelEntrySchema.safeParse(entry).success).toBe(true);
      expect(TierSchema.options).toContain(entry.minTier);
    }
  });

  it("every dtype has a positive byte size", () => {
    for (const entry of REGISTRY) {
      const sizes = Object.values(entry.dtypes);
      expect(sizes.length).toBeGreaterThan(0);
      for (const size of sizes) expect(size).toBeGreaterThan(0);
    }
  });

  it("ids are unique", () => {
    const ids = REGISTRY.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("rejects an entry with no dtypes", () => {
    const [first] = REGISTRY;
    expect(ModelEntrySchema.safeParse({ ...first, dtypes: {} }).success).toBe(false);
  });
});

describe("data/model-prices.json", () => {
  it("parses, every price has an as-of date and a source", async () => {
    const { ModelPriceFileSchema } = await import("./prices.ts");
    const file = (await import("../../../../data/model-prices.json", { with: { type: "json" } }))
      .default;
    const parsed = ModelPriceFileSchema.parse(file);
    for (const p of parsed.prices) expect(p.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

// Assessment 04.5c
describe("estimateCost", () => {
  it("multiplies input and output tokens by per-million prices, and keeps the as-of date", async () => {
    const { estimateCost } = await import("./prices.ts");
    const price = { inputPerMillion: 1, outputPerMillion: 5, asOf: "2026-12-14" };
    expect(estimateCost({ inputTokens: 2_000_000, outputTokens: 1_000_000 }, price)).toEqual({
      usd: 7,
      asOf: "2026-12-14",
    });
    expect(estimateCost({ inputTokens: 248, outputTokens: 131 }, price).usd).toBeCloseTo(0.000903);
  });
});
