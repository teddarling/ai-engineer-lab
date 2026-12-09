import { createMemoryDb, listCases, listReviews } from "@workbench/db";
import { describe, expect, it } from "vitest";
import golden from "../../../data/briefs.golden.json" with { type: "json" };
import { loadDataset, saveReview, seedDataset, tallyReviews } from "./index.ts";

// Assessment 02.7 (PGlite in Node)
describe("loadDataset", () => {
  it("rejects duplicate case ids", () => {
    const file = { name: "d", version: 1, cases: [golden.cases[0], golden.cases[0]] };
    const result = loadDataset(file);
    expect(result.ok || result.error.code).toBe("duplicate_ids");
  });

  it("loads the golden set, and seeding twice changes nothing", async () => {
    const result = loadDataset(golden);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const db = await createMemoryDb();
    const id = await seedDataset(db, result.value);
    await seedDataset(db, result.value);
    expect(id).toBe("briefs-golden@1");
    expect(await listCases(db, id)).toHaveLength(15);
  });
});

describe("saveReview", () => {
  const review = { traceId: "t1", datasetId: "briefs-golden@1", caseId: "B01" };

  it("rejects a fail without a note, as a value", async () => {
    const db = await createMemoryDb();
    const result = await saveReview(db, { ...review, verdict: "fail", note: "  " });
    expect(result).toMatchObject({ ok: false, error: { code: "note_required" } });
    expect(await listReviews(db, review.datasetId)).toEqual([]);
  });

  it("saves a pass without a note, and a fail with one", async () => {
    const db = await createMemoryDb();
    expect((await saveReview(db, { ...review, verdict: "pass", note: "" })).ok).toBe(true);
    expect(
      (await saveReview(db, { ...review, caseId: "B02", verdict: "fail", note: "No hook." })).ok,
    ).toBe(true);
    expect(await listReviews(db, review.datasetId)).toHaveLength(2);
  });
});

describe("tallyReviews", () => {
  it("counts labels once per case, from each case's newest review", () => {
    const tally = tallyReviews([
      { caseId: "B01", verdict: "fail", labels: ["no hook", "too long"] }, // newest for B01
      { caseId: "B02", verdict: "fail", labels: ["no hook", "no hook"] },
      { caseId: "B03", verdict: "pass", labels: [] },
      { caseId: "B01", verdict: "pass", labels: [] }, // older: ignored
    ]);
    expect(tally).toEqual({
      reviewed: 3,
      passed: 1,
      labels: [
        { label: "no hook", count: 2 },
        { label: "too long", count: 1 },
      ],
    });
  });
});
