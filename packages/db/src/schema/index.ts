import { snakeCase, text, timestamp } from "drizzle-orm/pg-core";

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
