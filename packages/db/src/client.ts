import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "./migrate.ts";

/**
 * The same shape as core's Result. It's repeated here because core depends on db,
 * so db can't import from core.
 */
export type DbResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } };

/** Rows from a raw SQL query, with the column names in order and how long it took. */
export interface SqlRows {
  readonly fields: readonly string[];
  readonly rows: readonly Record<string, unknown>[];
  readonly ms: number;
}

/**
 * The Workbench database. Code outside packages/db receives one of these instead of
 * importing PGlite or Drizzle itself.
 */
export interface WorkbenchDb {
  /** Typed queries with Drizzle. */
  readonly orm: PgliteDatabase;
  /** Runs raw SQL (one or more statements) and returns the last statement's rows. */
  readonly sql: (text: string) => Promise<DbResult<SqlRows>>;
  readonly close: () => Promise<void>;
}

const open = async (dataDir?: string): Promise<WorkbenchDb> => {
  // PGlite is Postgres compiled to WASM. The vector extension is pgvector.
  const client = await PGlite.create(dataDir, { extensions: { vector } });
  await migrate(client);

  return {
    orm: drizzle({ client }),
    sql: async (text) => {
      const start = performance.now();
      try {
        const results = await client.exec(text);
        const last = results.at(-1);
        return {
          ok: true,
          value: {
            fields: last?.fields.map((f) => f.name) ?? [],
            rows: (last?.rows ?? []) as Record<string, unknown>[],
            ms: performance.now() - start,
          },
        };
      } catch (error) {
        // A bad query is expected in a SQL box, so it comes back as a value.
        return {
          ok: false,
          error: {
            code: "sql_error",
            message: error instanceof Error ? error.message : String(error),
          },
        };
      }
    },
    close: () => client.close(),
  };
};

/** The app's database, stored in IndexedDB as "workbench". It survives reloads. */
export const createBrowserDb = (): Promise<WorkbenchDb> => open("idb://workbench");

/** A fresh database in memory, with the same migrations. For tests. */
export const createMemoryDb = (): Promise<WorkbenchDb> => open();
