import { desc, eq } from "drizzle-orm";
import type { WorkbenchDb } from "./client.ts";
import { evalCases, evalDatasets, evalResults, evalRuns, reviews } from "./schema/index.ts";

/** A row of the reviews table. */
export type ReviewRow = typeof reviews.$inferSelect;
/** A row of the eval_runs table. */
export type EvalRunRow = typeof evalRuns.$inferSelect;
/** A row of the eval_results table. */
export type EvalResultRow = typeof evalResults.$inferSelect;

/** Writes a dataset and its cases. Running it again with the same id changes nothing. */
export const upsertDataset = async (
  db: WorkbenchDb,
  dataset: typeof evalDatasets.$inferInsert,
  cases: readonly (typeof evalCases.$inferInsert)[],
): Promise<void> => {
  await db.orm.transaction(async (tx) => {
    await tx.insert(evalDatasets).values(dataset).onConflictDoNothing();
    if (cases.length)
      await tx
        .insert(evalCases)
        .values([...cases])
        .onConflictDoNothing();
  });
};

/** The cases of a dataset. */
export const listCases = (db: WorkbenchDb, datasetId: string) =>
  db.orm.select().from(evalCases).where(eq(evalCases.datasetId, datasetId));

/** Saves one review. */
export const insertReview = async (
  db: WorkbenchDb,
  row: typeof reviews.$inferInsert,
): Promise<void> => {
  await db.orm.insert(reviews).values(row);
};

/** Every review of a dataset, newest first. */
export const listReviews = (db: WorkbenchDb, datasetId: string): Promise<readonly ReviewRow[]> =>
  db.orm
    .select()
    .from(reviews)
    .where(eq(reviews.datasetId, datasetId))
    .orderBy(desc(reviews.createdAt));

/** Starts an eval run (status "running"). */
export const insertEvalRun = async (
  db: WorkbenchDb,
  row: typeof evalRuns.$inferInsert,
): Promise<void> => {
  await db.orm.insert(evalRuns).values(row);
};

/** Stores a finished run with all its results (an import): both, or neither. */
export const insertEvalRunWithResults = async (
  db: WorkbenchDb,
  run: typeof evalRuns.$inferInsert,
  results: readonly (typeof evalResults.$inferInsert)[],
): Promise<void> => {
  await db.orm.transaction(async (tx) => {
    await tx.insert(evalRuns).values(run);
    await tx.insert(evalResults).values([...results]);
  });
};

/** Marks a run finished (or cancelled, or failed) and stamps its end time. */
export const finishEvalRun = async (
  db: WorkbenchDb,
  id: string,
  status: "done" | "cancelled" | "failed",
): Promise<void> => {
  await db.orm.update(evalRuns).set({ status, endedAt: new Date() }).where(eq(evalRuns.id, id));
};

/** Saves the scorer results of one case. */
export const insertEvalResults = async (
  db: WorkbenchDb,
  rows: readonly (typeof evalResults.$inferInsert)[],
): Promise<void> => {
  if (rows.length) await db.orm.insert(evalResults).values([...rows]);
};

/** One run, or undefined. */
export const getEvalRun = async (db: WorkbenchDb, id: string): Promise<EvalRunRow | undefined> =>
  (await db.orm.select().from(evalRuns).where(eq(evalRuns.id, id)))[0];

/** Every run, newest first. */
export const listEvalRuns = (db: WorkbenchDb): Promise<readonly EvalRunRow[]> =>
  db.orm.select().from(evalRuns).orderBy(desc(evalRuns.startedAt));

/** The results of one run, by case and scorer. */
export const listEvalResults = (
  db: WorkbenchDb,
  runId: string,
): Promise<readonly EvalResultRow[]> =>
  db.orm
    .select()
    .from(evalResults)
    .where(eq(evalResults.runId, runId))
    .orderBy(evalResults.caseId, evalResults.scorer, evalResults.repeat);
