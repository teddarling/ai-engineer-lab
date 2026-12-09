import { integer, snakeCase, text, timestamp } from "drizzle-orm/pg-core";

/**
 * The Workbench database schema. Tables are added in each module's prep.
 * `snakeCase.table` maps camelCase fields to snake_case columns (drizzle-orm v1
 * sets casing here, not in drizzle.config.ts).
 */

/** Small key/value facts about this install. */
export const appMeta = snakeCase.table("app_meta", {
  key: text().primaryKey(),
  value: text().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** Stretch task: a second table, with its own generated migration. */
export const labNotes = snakeCase.table("lab_notes", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  task: integer().notNull(),
  note: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
