import { defineConfig } from "drizzle-kit";

// `pnpm --filter @workbench/db generate` writes SQL migrations from the schema.
// drizzle-kit v1 puts each one in its own folder: src/migrations/<timestamp>_<name>/migration.sql.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./src/migrations",
});
