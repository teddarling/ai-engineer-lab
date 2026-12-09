import { createBrowserDb, type WorkbenchDb } from "@workbench/db";

let db: Promise<WorkbenchDb> | undefined;

/**
 * The tab's database, opened (and migrated) the first time it's needed.
 * PGlite allows one connection per tab, so there's exactly one, outside React.
 */
export const getDb = (): Promise<WorkbenchDb> => {
  db ??= createBrowserDb();
  return db;
};

import.meta.hot?.dispose(async () => {
  await (await db)?.close();
  db = undefined;
});
