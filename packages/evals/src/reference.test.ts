import {
  createMemoryDb,
  getEvalRun,
  insertEvalResults,
  insertEvalRun,
  listEvalResults,
  listEvalRuns,
  type WorkbenchDb,
} from "@workbench/db";
import { describe, expect, it } from "vitest";
import { exportReferenceRuns, importReferenceRuns, type ReferenceFile } from "./reference.ts";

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
    const id = (await listEvalRuns(db))[0]!.id;
    expect(await getEvalRun(db, id)).toMatchObject({
      source: "reference",
      machine: "Apple M4 Max, 48 GB unified",
      tier: "G3",
    });
    expect(await listEvalResults(db, id)).toHaveLength(1);
  });
});

describe("importReferenceRuns keeps every run", () => {
  const hash = "1a2b3c4d";
  const run = file.runs[0]!;

  it("imports a second file from the same machine", async () => {
    const db = await createMemoryDb();
    await importReferenceRuns(db, file, hash);
    const later = { ...file, runs: [{ ...run, dtype: "q4" }] };
    expect(await importReferenceRuns(db, later, hash)).toEqual({ ok: true, imported: 1 });
  });

  it("keeps runs apart under a very long machine name", async () => {
    const db = await createMemoryDb();
    const long = { ...file, machine: "x".repeat(130), runs: [run, { ...run, variant: "repair" }] };
    expect(await importReferenceRuns(db, long, hash)).toEqual({ ok: true, imported: 2 });
  });

  it("rejects a run that repeats a result, and stores nothing", async () => {
    const db = await createMemoryDb();
    const bad = { ...file, runs: [{ ...run, results: [...run.results, ...run.results] }] };
    expect(await importReferenceRuns(db, bad, hash)).toMatchObject({ ok: false });
    expect(await listEvalRuns(db)).toEqual([]);
  });
});

describe("exportReferenceRuns", () => {
  const meta = { machine: "This machine", tier: "G2", recorded: "2026-12-15" };
  const save = async (db: WorkbenchDb, id: string, datasetHash: string) => {
    const { results, ...run } = file.runs[0]!;
    const { datasetId } = file;
    await insertEvalRun(db, { ...run, id, datasetId, datasetHash, status: "done" });
    await insertEvalResults(
      db,
      results.map((r) => ({ runId: id, traceId: null, ...r })),
    );
  };

  it("writes a file that importReferenceRuns accepts", async () => {
    const db = await createMemoryDb();
    await save(db, "a", "1a2b3c4d");
    const out = await exportReferenceRuns(db, ["a"], meta);
    if (!out.ok) throw new Error(out.error);
    const other = await createMemoryDb();
    expect(await importReferenceRuns(other, out.file, "1a2b3c4d")).toEqual({
      ok: true,
      imported: 1,
    });
  });

  it("refuses to label two datasets with one hash", async () => {
    const db = await createMemoryDb();
    await save(db, "a", "11111111");
    await save(db, "b", "22222222");
    expect(await exportReferenceRuns(db, ["a", "b"], meta)).toMatchObject({ ok: false });
  });

  it("says so when there's nothing to export", async () => {
    expect(await exportReferenceRuns(await createMemoryDb(), [], meta)).toMatchObject({
      ok: false,
    });
  });

  it("doesn't pass another machine's runs off as this one's", async () => {
    const db = await createMemoryDb();
    await importReferenceRuns(db, file, "1a2b3c4d");
    const id = (await listEvalRuns(db))[0]!.id;
    expect(await exportReferenceRuns(db, [id], meta)).toMatchObject({ ok: false });
  });

  it("keeps load times, and a machine can be listed with no runs yet", async () => {
    const db = await createMemoryDb();
    const timed = {
      ...file,
      runs: [{ ...file.runs[0]!, loadMs: 1500, loadFrom: "cache" as const }],
    };
    await importReferenceRuns(db, timed, "1a2b3c4d");
    expect((await listEvalRuns(db))[0]).toMatchObject({ loadMs: 1500, loadFrom: "cache" });
    const empty = { ...file, runs: [], note: "Not recorded yet." };
    expect(await importReferenceRuns(db, empty, "1a2b3c4d")).toEqual({ ok: true, imported: 0 });
  });
});
