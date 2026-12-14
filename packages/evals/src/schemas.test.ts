import { describe, expect, it } from "vitest";
import golden from "../../../data/briefs.golden.json" with { type: "json" };
import { FixtureFileSchema } from "./fixtures.ts";
import { DatasetFileSchema, EvalResultSchema } from "./schemas.ts";

describe("data/briefs.golden.json", () => {
  it("parses, with 15 briefs", () => {
    const parsed = DatasetFileSchema.parse(golden);
    expect(parsed.cases).toHaveLength(15);
  });
});

describe("data/fixtures/json", () => {
  const files = import.meta.glob("../../../data/fixtures/json/*.json", {
    eager: true,
    import: "default",
  });

  it("every fixture file parses, with one output per golden brief", () => {
    expect(Object.keys(files).length).toBeGreaterThan(0);
    for (const [path, raw] of Object.entries(files)) {
      const file = FixtureFileSchema.parse(raw);
      expect(file.outputs, path).toHaveLength(15);
    }
  });
});

describe("EvalResultSchema", () => {
  it("keeps tokens and speed next to the score", () => {
    const parsed = EvalResultSchema.parse({
      runId: "r1",
      caseId: "B01",
      scorer: "parses",
      score: 1,
      note: "",
      traceId: null,
      repeat: 0,
      metrics: {
        inputTokens: 52,
        outputTokens: 112,
        reasoningTokens: 0,
        durationMs: 713,
        outputTokensPerSec: 165,
      },
    });
    expect(parsed.metrics.outputTokens).toBe(112);
    expect(() => EvalResultSchema.parse({ ...parsed, score: 2 })).toThrow();
  });
});

describe("data/briefs.torture.json", () => {
  it("parses, with 10 hard briefs", async () => {
    const torture = (await import("../../../data/briefs.torture.json", { with: { type: "json" } }))
      .default;
    expect(DatasetFileSchema.parse(torture).cases).toHaveLength(10);
  });
});

describe("datasetHash", () => {
  it("is stable, and changes when a case changes", async () => {
    const { datasetHash } = await import("./dataset.ts");
    const cases = [{ id: "B01", input: { brief: "Herbs" }, tags: [] }];
    expect(datasetHash({ cases })).toBe(datasetHash({ cases: [...cases] }));
    expect(datasetHash({ cases })).not.toBe(
      datasetHash({ cases: [{ ...cases[0]!, input: { brief: "Herbs!" } }] }),
    );
    expect(datasetHash({ cases })).toMatch(/^[0-9a-f]{8}$/);
  });
});
