import type { PGlite } from "@electric-sql/pglite";

/** One migration: its folder name (which sorts by timestamp) and its SQL. */
export interface Migration {
  readonly name: string;
  readonly sql: string;
}

/**
 * Turns bundled migration files into an ordered list. drizzle-kit v1 writes one folder
 * per migration, `<timestamp>_<name>/migration.sql`, so the folder name is the id.
 */
export const toMigrations = (files: Readonly<Record<string, string>>): readonly Migration[] =>
  Object.entries(files)
    .map(([path, sql]) => ({ name: path.split("/").at(-2) ?? path, sql }))
    .toSorted((a, b) => a.name.localeCompare(b.name));

/** The migrations that haven't been applied yet, in order. */
export const pendingMigrations = (
  all: readonly Migration[],
  applied: ReadonlySet<string>,
): readonly Migration[] => all.filter((m) => !applied.has(m.name));

// Vite bundles every migration's SQL into the app as a string, at build time.
// That's how migrations reach the browser without a server.
export const bundledMigrations: readonly Migration[] = toMigrations(
  import.meta.glob<string>("./migrations/*/migration.sql", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
);

/**
 * Brings a database up to date and returns the names it applied.
 * It's a fold over the pending migrations: each one runs in its own transaction and
 * is recorded in `_migrations`, so running `migrate` again is a no-op.
 */
export const migrate = async (
  client: PGlite,
  migrations: readonly Migration[] = bundledMigrations,
): Promise<readonly string[]> => {
  await client.exec(
    "CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const { rows } = await client.query<{ name: string }>("SELECT name FROM _migrations");
  const applied = new Set(rows.map((r) => r.name));

  return pendingMigrations(migrations, applied).reduce<Promise<readonly string[]>>(
    async (done, migration) => {
      const names = await done;
      await client.transaction(async (tx) => {
        await tx.exec(migration.sql);
        await tx.query("INSERT INTO _migrations (name) VALUES ($1)", [migration.name]);
      });
      return [...names, migration.name];
    },
    Promise.resolve([]),
  );
};
