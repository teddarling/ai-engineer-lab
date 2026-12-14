import { describe, expect, it } from "vitest";
import { compareRuns } from "./compare.ts";

const m = (
  inputTokens: number,
  outputTokens: number,
  durationMs = 1000,
  outputTokensPerSec = 100,
) => ({
  inputTokens,
  outputTokens,
  reasoningTokens: 0,
  durationMs,
  outputTokensPerSec,
});
/** Rows for one run: [caseId, scores per repeat]. */
const run = (
  id: string,
  cases: readonly [string, readonly number[]][],
  hash: string | null = "h1",
) => ({
  id,
  datasetHash: hash,
  results: cases.flatMap(([caseId, scores]) =>
    scores.map((score, repeat) => ({
      caseId,
      scorer: "schemaValid",
      repeat,
      score,
      metrics: m(100, 50),
    })),
  ),
});

describe("compareRuns", () => {
  // Assessment 04.4
  it("labels fixed, broke, same-pass, same-fail, and flaky cases", () => {
    const a = run("a", [
      ["B01", [0, 0, 0]],
      ["B02", [1, 1, 1]],
      ["B03", [1, 1, 1]],
      ["B04", [0, 0, 0]],
      ["B05", [1, 1, 1]],
    ]);
    const b = run("b", [
      ["B01", [1, 1, 1]],
      ["B02", [0, 0, 0]],
      ["B03", [1, 1, 1]],
      ["B04", [0, 0, 0]],
      ["B05", [1, 0, 1]],
    ]);
    const status = Object.fromEntries(
      compareRuns(a, b, "schemaValid").cases.map((c) => [c.caseId, c.status]),
    );
    expect(status).toEqual({
      B01: "fixed",
      B02: "broke",
      B03: "same-pass",
      B04: "same-fail",
      B05: "flaky",
    });
  });

  // Assessment 04.5
  it("flags cases present in only one run, and runs on different datasets", () => {
    const a = run(
      "a",
      [
        ["B01", [1]],
        ["B02", [1]],
      ],
      "h1",
    );
    const b = run(
      "b",
      [
        ["B02", [1]],
        ["B16", [0]],
      ],
      "h2",
    );
    const result = compareRuns(a, b, "schemaValid");
    expect(result.cases.map((c) => `${c.caseId}:${c.status}`)).toEqual([
      "B01:only-a",
      "B02:same-pass",
      "B16:only-b",
    ]);
    expect(result.sameDataset).toBe(false);
  });

  // Assessment 04.5b
  it("summarizes pass rate, median tokens, tokens per passing case, and tokens/sec from metrics", () => {
    const a = {
      id: "a",
      datasetHash: "h1",
      results: [
        {
          caseId: "B01",
          scorer: "schemaValid",
          repeat: 0,
          score: 1,
          metrics: m(100, 50, 800, 150),
        },
        {
          caseId: "B02",
          scorer: "schemaValid",
          repeat: 0,
          score: 0,
          metrics: m(120, 300, 2400, 140),
        },
        { caseId: "B03", scorer: "schemaValid", repeat: 0, score: 1, metrics: m(90, 60, 900, 160) },
      ],
    };
    const { a: s } = compareRuns(a, a, "schemaValid");
    expect(s.passRate).toBeCloseTo(2 / 3);
    expect(s).toMatchObject({
      medianInputTokens: 100,
      medianOutputTokens: 60,
      medianMs: 900,
      outputTokensPerSec: 150,
    });
    // (150 + 420 + 150) tokens ÷ 2 passing cases
    expect(s.tokensPerPass).toBe(360);
  });
});

describe("tokensPerPass with repeats", () => {
  it("counts every repeat's tokens, not just the first", () => {
    const rows = [0, 1, 2].map((repeat) => ({
      caseId: "B01",
      scorer: "schemaValid",
      repeat,
      score: repeat === 0 ? 1 : 0,
      metrics: m(100, 50),
    }));
    // Three runs of 150 tokens, one pass: 450 tokens per valid plan, not 150.
    expect(
      compareRuns(
        { id: "a", datasetHash: "h", results: rows },
        { id: "b", datasetHash: "h", results: rows },
        "schemaValid",
      ).a.tokensPerPass,
    ).toBe(450);
  });
});
