import {
  doublePrecision,
  index,
  integer,
  jsonb,
  primaryKey,
  snakeCase,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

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

// Module 02: briefs and drafts, and the first eval tables (datasets and human reviews).

/** A creator's brief, typed or spoken. */
export const briefs = snakeCase.table("briefs", {
  id: text().primaryKey(),
  text: text().notNull(),
  /** "typed" | "spoken" */
  source: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** A draft script for a brief, and how it was made. */
export const drafts = snakeCase.table("drafts", {
  id: text().primaryKey(),
  briefId: text()
    .notNull()
    .references(() => briefs.id, { onDelete: "cascade" }),
  text: text().notNull(),
  modelId: text().notNull(),
  promptVersion: text().notNull(),
  /** "done" | "aborted" */
  status: text().notNull(),
  traceId: text().references(() => traces.id, { onDelete: "set null" }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** A named, versioned list of inputs. */
export const evalDatasets = snakeCase.table("eval_datasets", {
  /** "briefs-golden@1" */
  id: text().primaryKey(),
  name: text().notNull(),
  version: integer().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** One input in a dataset. */
export const evalCases = snakeCase.table(
  "eval_cases",
  {
    datasetId: text()
      .notNull()
      .references(() => evalDatasets.id, { onDelete: "cascade" }),
    caseId: text().notNull(),
    input: jsonb().notNull(),
    tags: jsonb().notNull(),
    notes: text(),
  },
  (t) => [primaryKey({ columns: [t.datasetId, t.caseId] })],
);

/** A person's verdict on one traced draft. */
export const reviews = snakeCase.table("reviews", {
  id: text().primaryKey(),
  datasetId: text().notNull(),
  caseId: text().notNull(),
  traceId: text().notNull(),
  /** "pass" | "fail" */
  verdict: text().notNull(),
  note: text().notNull(),
  labels: jsonb().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** One run of an eval: a dataset through one task, on one model, with one variant. */
export const evalRuns = snakeCase.table("eval_runs", {
  id: text().primaryKey(),
  /** The eval's name, e.g. "script-plan-json". */
  name: text().notNull(),
  /** "briefs-golden@1": runs on different dataset versions aren't comparable. */
  datasetId: text().notNull(),
  model: text().notNull(),
  device: text().notNull(),
  dtype: text().notNull(),
  /** What changed between runs of the same eval, e.g. the strategy: "repair". */
  variant: text().notNull(),
  /** "running" | "done" | "cancelled" | "failed" */
  status: text().notNull(),
  startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp({ withTimezone: true }),
  /** How many times each case ran (M04). Sampling makes one run noisy. */
  repeats: integer().notNull().default(1),
  /** The device tier the run was made on (M04), so "slow here" isn't read as "bad model". */
  tier: text(),
  /** "local" for this browser's runs, "reference" for imported runs from the author's machines. */
  source: text().notNull().default("local"),
  /** Reference runs: the machine they were recorded on. */
  machine: text(),
  /** A hash of the dataset's cases, so runs on different datasets are never compared silently. */
  datasetHash: text(),
  /** How long the model took to load for this run (M04)… */
  loadMs: doublePrecision(),
  /** …and from where: "download" (cold), "cache" (warm), or "memory" (already loaded). */
  loadFrom: text(),
});

/** One scorer's result on one case of a run. */
export const evalResults = snakeCase.table(
  "eval_results",
  {
    runId: text()
      .notNull()
      .references(() => evalRuns.id, { onDelete: "cascade" }),
    caseId: text().notNull(),
    scorer: text().notNull(),
    /** Which repeat of the case this is, from 0 (M04). */
    repeat: integer().notNull().default(0),
    /** 0 to 1. Most code scorers return 0 or 1. */
    score: doublePrecision().notNull(),
    note: text().notNull(),
    traceId: text().references(() => traces.id, { onDelete: "set null" }),
    /** Tokens and speed for the case (from its trace). Recorded next to scores, not scored. */
    metrics: jsonb().notNull(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.caseId, t.scorer, t.repeat] })],
);
