import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  bundledMigrations,
  createMemoryDb,
  migrate,
  pendingMigrations,
  schema,
  toMigrations,
} from "./index.ts";

describe("migrations", () => {
  it("apply to an empty in-memory database, and the vector extension exists", async () => {
    const db = await createMemoryDb();
    const ext = await db.sql("select extname from pg_extension where extname = 'vector'");
    expect(ext.ok && ext.value.rows).toEqual([{ extname: "vector" }]);
    const distance = await db.sql("select '[1,0]'::vector <=> '[0,1]'::vector as d");
    expect(distance.ok && distance.value.rows[0]?.d).toBe(1);
  });

  it("are a no-op the second time", async () => {
    const client = await PGlite.create({ extensions: { vector } });
    expect(await migrate(client)).toEqual(bundledMigrations.map((m) => m.name));
    expect(await migrate(client)).toEqual([]);
  });

  it("include the lab_notes table (stretch task)", async () => {
    const db = await createMemoryDb();
    const r = await db.sql(
      "insert into lab_notes (task, note) values (1, 'frozen') returning task",
    );
    expect(r.ok && r.value.rows).toEqual([{ task: 1 }]);
  });

  it("are sorted by folder name, and only pending ones run", () => {
    const all = toMigrations({
      "./migrations/20260102_b/migration.sql": "B",
      "./migrations/20260101_a/migration.sql": "A",
    });
    expect(all.map((m) => m.name)).toEqual(["20260101_a", "20260102_b"]);
    expect(pendingMigrations(all, new Set(["20260101_a"])).map((m) => m.name)).toEqual([
      "20260102_b",
    ]);
  });
});

describe("WorkbenchDb", () => {
  it("runs typed Drizzle queries on the migrated schema", async () => {
    const { orm } = await createMemoryDb();
    await orm.insert(schema.appMeta).values({ key: "k", value: "v" });
    const [row] = await orm.select().from(schema.appMeta).where(eq(schema.appMeta.key, "k"));
    expect(row?.value).toBe("v");
    expect(row?.updatedAt).toBeInstanceOf(Date);
  });

  it("returns a bad query as a value, not a throw", async () => {
    const db = await createMemoryDb();
    const result = await db.sql("select * from no_such_table");
    expect(result.ok).toBe(false);
  });
});
