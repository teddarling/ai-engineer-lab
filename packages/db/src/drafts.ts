import { desc, eq } from "drizzle-orm";
import type { WorkbenchDb } from "./client.ts";
import { briefs, drafts } from "./schema/index.ts";

/** A row of the drafts table. */
export type DraftRow = typeof drafts.$inferSelect;

/** Saves a brief. */
export const saveBrief = async (
  db: WorkbenchDb,
  row: typeof briefs.$inferInsert,
): Promise<void> => {
  await db.orm.insert(briefs).values(row).onConflictDoNothing();
};

/** Saves a finished (or stopped) draft. */
export const saveDraft = async (
  db: WorkbenchDb,
  row: typeof drafts.$inferInsert,
): Promise<void> => {
  await db.orm.insert(drafts).values(row);
};

/** The newest drafts, with their briefs. */
export const listDrafts = async (db: WorkbenchDb, limit = 20) =>
  db.orm
    .select({ draft: drafts, brief: briefs })
    .from(drafts)
    .innerJoin(briefs, eq(drafts.briefId, briefs.id))
    .orderBy(desc(drafts.createdAt))
    .limit(limit);
