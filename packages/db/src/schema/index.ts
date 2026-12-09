import { doublePrecision, index, jsonb, snakeCase, text, timestamp } from "drizzle-orm/pg-core";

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

// Module 01: traces, spans, and measured device profiles.

/** One trace: a tree of spans that started from one action (a generate, a bench run). */
export const traces = snakeCase.table("traces", {
  id: text().primaryKey(),
  /** The root span's name. */
  name: text().notNull(),
  startedAt: timestamp({ withTimezone: true, mode: "date" }).notNull(),
  durationMs: doublePrecision(),
  status: text().notNull(),
});

/** Every span, with its attributes (tokens, speed, device) as JSON. */
export const spans = snakeCase.table(
  "spans",
  {
    id: text().primaryKey(),
    traceId: text()
      .notNull()
      .references(() => traces.id, { onDelete: "cascade" }),
    parentId: text(),
    name: text().notNull(),
    kind: text().notNull(),
    startMs: doublePrecision().notNull(),
    endMs: doublePrecision(),
    status: text().notNull(),
    attrs: jsonb().notNull(),
    input: jsonb(),
    output: jsonb(),
    error: jsonb(),
  },
  (t) => [index("spans_trace_id_idx").on(t.traceId)],
);

/** Measured speeds per model × device × dtype on this machine, from the bench. */
export const deviceProfiles = snakeCase.table("device_profiles", {
  id: text().primaryKey(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  modelId: text().notNull(),
  device: text().notNull(),
  dtype: text().notNull(),
  tokensPerSec: doublePrecision().notNull(),
  /** The full bench result: every run's timings and tokens. */
  bench: jsonb().notNull(),
  /** The capability profile at the time of the run. */
  profile: jsonb().notNull(),
  traceId: text().references(() => traces.id, { onDelete: "set null" }),
});
