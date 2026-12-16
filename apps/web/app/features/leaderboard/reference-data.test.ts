import { readdirSync, readFileSync } from "node:fs";
import { datasetHash, loadDataset, ReferenceFileSchema } from "@workbench/evals";
import { findModel } from "@workbench/core/models";
import { describe, expect, it } from "vitest";
import golden from "../../../../../data/briefs.golden.json" with { type: "json" };

const DIR = new URL("../../../../../data/reference-runs/", import.meta.url);
const files = readdirSync(DIR).filter((f) => f.startsWith("m04-") && f.endsWith(".json"));
const loaded = loadDataset(golden);
if (!loaded.ok) throw new Error(loaded.error.message);
const { cases } = loaded.value;

// Assessment 04.10, without a browser: what the lab imports is valid and comparable.
describe.each(files)("data/reference-runs/%s", (name) => {
  const file = ReferenceFileSchema.parse(JSON.parse(readFileSync(new URL(name, DIR), "utf8")));

  it("used this version of the briefs", () => {
    expect(file.datasetHash).toBe(datasetHash(loaded.value));
  });

  it("has every brief in each run, or says why it has no runs", () => {
    if (file.runs.length === 0) expect(file.note).toBeTruthy();
    for (const run of file.runs) {
      expect(findModel(run.model), run.model).toBeDefined();
      expect(new Set(run.results.map((r) => r.caseId))).toEqual(new Set(cases.map((c) => c.id)));
    }
  });
});
