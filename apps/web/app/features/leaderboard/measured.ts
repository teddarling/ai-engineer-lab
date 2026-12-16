import { listEvalResults, listEvalRuns, type WorkbenchDb } from "@workbench/db";
import { EVERY_SCORER, leaderboard } from "@workbench/evals";
import { scriptPlanJson } from "~/evals/script-plan-json";
import { casesFor, GOLDEN_HASH } from "./cases";

/**
 * Stretch 3: this machine's runs on every golden brief, scored on every scorer. Valid isn't
 * good, so schemaValid alone can't pick a default, and five smoke briefs are too few to.
 */
export const measuredRows = async (db: WorkbenchDb) => {
  const runs = (await listEvalRuns(db)).filter(
    (r) => r.name === scriptPlanJson.name && r.status === "done" && r.source === "local",
  );
  const entries = await Promise.all(
    runs.map(async (run) => ({ run, results: await listEvalResults(db, run.id) })),
  );
  return leaderboard(entries, {
    caseIds: casesFor("all").map((c) => c.id),
    scorer: EVERY_SCORER,
    datasetHash: GOLDEN_HASH,
  }).filter((r) => !r.otherDataset);
};
