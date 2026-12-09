import { desc, eq } from "drizzle-orm";
import type { WorkbenchDb } from "./client.ts";
import { evalCases, evalDatasets, reviews } from "./schema/index.ts";

/** A row of the reviews table. */
export type ReviewRow = typeof reviews.$inferSelect;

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
