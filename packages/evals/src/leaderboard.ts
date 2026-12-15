import { summarize, tally } from "./compare.ts";
import { median } from "./efficiency.ts";
import type { EvalMetrics } from "./schemas.ts";

/** The scorer name for "passed every scorer". */
export const EVERY_SCORER = "every scorer";

interface ResultRow {
  readonly caseId: string;
  readonly scorer: string;
  readonly repeat: number;
  readonly score: number;
  readonly metrics: unknown;
}

/** The part of an eval_runs row the leaderboard reads. */
export interface BoardRun {
  readonly id: string;
  readonly model: string;
  readonly device: string;
  readonly dtype: string;
  readonly variant: string;
  readonly status: string;
  readonly source: string;
  readonly machine: string | null;
  readonly tier: string | null;
  readonly datasetHash: string | null;
  readonly loadMs: number | null;
  readonly loadFrom: string | null;
}

/** A run and its results. */
export interface BoardEntry {
  readonly run: BoardRun;
  readonly results: readonly ResultRow[];
}

/** One leaderboard row: one machine × model × weights × variant, on the cases in view. */
export interface BoardRow extends BoardRun {
  readonly cases: number;
  readonly repeats: number;
  /** Cases that passed every repeat ÷ cases, as /evals/compare counts them. */
  readonly passRate: number;
  /** Null with one repeat: one run can't show flakiness. */
  readonly flaky: number | null;
  readonly medianMs: number;
  readonly medianTtftMs: number | null;
  readonly outputTokensPerSec: number;
  readonly medianInputTokens: number;
  readonly medianOutputTokens: number;
  readonly medianReasoningTokens: number;
  readonly tokensPerPass: number | null;
  /** Means, for what a batch costs: one long brief counts in a total. */
  readonly meanInputTokens: number;
  readonly meanOutputTokens: number;
  readonly meanMs: number;
  readonly coldLoadMs: number | null;
  readonly warmLoadMs: number | null;
  readonly otherDataset: boolean;
}

/** One entry per case and repeat: metrics repeat on every scorer's row. */
const executions = (results: readonly ResultRow[]) => [
  ...new Map(results.map((r) => [`${r.caseId}#${r.repeat}`, r] as const)).values(),
];

/** Adds an "every scorer" result per case and repeat: 1 only if all the scorers passed. */
export const withEveryScorer = <Row extends ResultRow>(results: readonly Row[]): Row[] => {
  const passed = new Map<string, boolean>();
  for (const r of results) {
    const key = `${r.caseId}#${r.repeat}`;
    passed.set(key, (passed.get(key) ?? true) && r.score >= 1);
  }
  const every = executions(results).map((r) => ({
    ...(r as Row),
    scorer: EVERY_SCORER,
    score: passed.get(`${r.caseId}#${r.repeat}`) ? 1 : 0,
  }));
  return [...results, ...every];
};

const mean = (values: readonly number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

/** The same weights on the same machine: what a load time belongs to. */
const weightsOf = (r: BoardRun) => [r.source, r.machine, r.model, r.device, r.dtype].join("|");

const toRow = (
  run: BoardRun,
  inView: readonly ResultRow[],
  opts: { readonly scorer: string; readonly datasetHash: string },
  loads: { readonly cold: number | null; readonly warm: number | null },
): BoardRow => {
  const scored = opts.scorer === EVERY_SCORER ? withEveryScorer(inView) : inView;
  const cases = [...tally(scored, opts.scorer).values()];
  const repeats = Math.max(1, ...cases.map((c) => c.runs));
  const metrics = executions(inView).map((r) => (r.metrics ?? {}) as Partial<EvalMetrics>);
  const ttfts = metrics.flatMap((m) => (m.ttftMs === undefined ? [] : [m.ttftMs]));
  return {
    ...run,
    ...summarize(scored, opts.scorer),
    cases: cases.length,
    repeats,
    flaky: repeats > 1 ? cases.filter((c) => c.passed > 0 && c.passed < c.runs).length : null,
    medianTtftMs: ttfts.length ? median(ttfts) : null,
    meanInputTokens: mean(metrics.map((m) => m.inputTokens ?? 0)),
    meanOutputTokens: mean(metrics.map((m) => m.outputTokens ?? 0)),
    meanMs: mean(metrics.map((m) => m.durationMs ?? 0)),
    coldLoadMs: loads.cold,
    warmLoadMs: loads.warm,
    otherDataset: run.datasetHash !== opts.datasetHash,
  };
};

/**
 * Finished runs as comparable rows. Every row is scored on the same cases: a full run
 * counts in the smoke view on those cases alone, and a run that skipped one isn't shown.
 * Failed and unfinished runs aren't results. `entries` are newest first. Pure.
 */
export const leaderboard = (
  entries: readonly BoardEntry[],
  opts: {
    readonly caseIds: readonly string[];
    readonly scorer: string;
    readonly datasetHash: string;
  },
): readonly BoardRow[] => {
  const done = entries.filter((e) => e.run.status === "done");
  const newestLoad = (run: BoardRun, from: string) =>
    done.find((e) => e.run.loadFrom === from && weightsOf(e.run) === weightsOf(run))?.run.loadMs ??
    null;
  const wanted = new Set(opts.caseIds);
  const seen = new Set<string>();
  return done.flatMap(({ run, results }) => {
    const inView = results.filter((r) => wanted.has(r.caseId));
    if (new Set(inView.map((r) => r.caseId)).size < wanted.size) return [];
    const key = `${weightsOf(run)}|${run.variant}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const loads = { cold: newestLoad(run, "download"), warm: newestLoad(run, "cache") };
    return [toRow(run, inView, opts, loads)];
  });
};

/** Sorts a copy. Empty values go last either way: "no data" is never the best or the worst. */
export const sortRows = <Row>(
  rows: readonly Row[],
  value: (row: Row) => number | string | null,
  direction: "asc" | "desc",
): Row[] =>
  rows.toSorted((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const order = x < y ? -1 : x > y ? 1 : 0;
    return direction === "asc" ? order : -order;
  });
