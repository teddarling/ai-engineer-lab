import { createMemoryDb, getEvalRun, listEvalResults } from "@workbench/db";
import { describe, expect, it } from "vitest";
import { importReferenceRuns, type ReferenceFile } from "./reference.ts";

const file: ReferenceFile = {
  machine: "Apple M4 Max, 48 GB unified",
  tier: "G3",
  recorded: "2026-12-14, Chrome",
  datasetId: "briefs-golden@1",
  datasetHash: "1a2b3c4d",
  runs: [
    {
      name: "script-plan-json",
      model: "onnx-community/gpt-oss-20b-ONNX",
      device: "webgpu",
      dtype: "q4f16",
      variant: "v2",
      repeats: 1,
      results: [
        {
          caseId: "B01",
          scorer: "schemaValid",
          repeat: 0,
          score: 1,
          note: "",
          metrics: {
            inputTokens: 244,
            outputTokens: 519,
            reasoningTokens: 380,
            durationMs: 7614,
            outputTokensPerSec: 72,
          },
        },
      ],
    },
  ],
};

describe("importReferenceRuns", () => {
  // Assessment 04.8
  it("rejects a file whose dataset hash doesn't match", async () => {
    const db = await createMemoryDb();
    const result = await importReferenceRuns(db, file, "ffffffff");
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.error).toMatch(/another dataset/);
  });

  it("imports runs as source 'reference' with the machine, once", async () => {
    const db = await createMemoryDb();
    expect(await importReferenceRuns(db, file, "1a2b3c4d")).toEqual({ ok: true, imported: 1 });
    expect(await importReferenceRuns(db, file, "1a2b3c4d")).toEqual({ ok: true, imported: 0 });
    const id = "ref-apple-m4-max-48-gb-unified-0-gpt-oss-20b-ONNX-v2";
    expect(await getEvalRun(db, id)).toMatchObject({
      source: "reference",
      machine: "Apple M4 Max, 48 GB unified",
      tier: "G3",
    });
    expect(await listEvalResults(db, id)).toHaveLength(1);
  });
});
