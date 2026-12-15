import { median, tokensPerPass } from "./efficiency.ts";
import type { EvalMetrics } from "./schemas.ts";

/** How one case moved between run A and run B. */
export type CaseStatus =
  | "fixed"
  | "broke"
  | "same-pass"
  | "same-fail"
  | "flaky"
  | "only-a"
  | "only-b";

/** The part of an eval_results row compareRuns reads. */
interface ResultRow {
  readonly caseId: string;
  readonly scorer: string;
  readonly repeat: number;
  readonly score: number;
  readonly metrics: unknown;
}

/** A run's results, and the dataset it ran on. */
export interface RunForCompare {
  readonly id: string;
  readonly datasetHash: string | null;
  readonly results: readonly ResultRow[];
}

/** One case, both sides: passes out of repeats, and what changed. */
export interface CaseCompare {
  readonly caseId: string;
  readonly a: { readonly passed: number; readonly runs: number } | null;
  readonly b: { readonly passed: number; readonly runs: number } | null;
  readonly status: CaseStatus;
}

/** A run in a few numbers. Tokens and speed are medians per case: one long brief skews sums. */
export interface RunSummary {
  readonly passRate: number;
  readonly medianMs: number;
  readonly medianInputTokens: number;
  readonly medianOutputTokens: number;
  /** Of the output tokens, how many were thinking (M04-03). */
  readonly medianReasoningTokens: number;
  readonly tokensPerPass: number | null;
  readonly outputTokensPerSec: number;
}

const metricsOf = (m: unknown) => (m ?? {}) as Partial<EvalMetrics>;

/** Passes out of runs for each case, for one scorer. */
export const tally = (results: readonly ResultRow[], scorer: string) => {
  const byCase = new Map<string, { passed: number; runs: number }>();
  for (const r of results) {
    if (r.scorer !== scorer) continue;
    const t = byCase.get(r.caseId) ?? { passed: 0, runs: 0 };
    byCase.set(r.caseId, { passed: t.passed + (r.score >= 1 ? 1 : 0), runs: t.runs + 1 });
  }
  return byCase;
};

/** Passed some repeats and failed others. */
const mixed = (t: { passed: number; runs: number }) => t.passed > 0 && t.passed < t.runs;

const statusOf = (a: CaseCompare["a"], b: CaseCompare["b"]): CaseStatus => {
  if (!a) return "only-b";
  if (!b) return "only-a";
  // A case that sometimes passes and sometimes fails is a finding, not noise to average away.
  if (mixed(a) || mixed(b)) return "flaky";
  const aPass = a.passed === a.runs;
  const bPass = b.passed === b.runs;
  return aPass && bPass ? "same-pass" : !aPass && !bPass ? "same-fail" : bPass ? "fixed" : "broke";
};

/** One case-and-repeat per entry: metrics are stored on every scorer's row. */
const executions = (results: readonly ResultRow[]) => [
  ...new Map(
    results.map((r) => [`${r.caseId}#${r.repeat}`, metricsOf(r.metrics)] as const),
  ).values(),
];

/** Pass rate, medians, and tokens per pass for one run and scorer. */
export const summarize = (results: readonly ResultRow[], scorer: string): RunSummary => {
  const cases = [...tally(results, scorer).values()];
  const runs = executions(results);
  return {
    passRate: cases.length ? cases.filter((c) => c.passed === c.runs).length / cases.length : 0,
    medianMs: median(runs.map((m) => m.durationMs ?? 0)),
    medianInputTokens: median(runs.map((m) => m.inputTokens ?? 0)),
    medianOutputTokens: median(runs.map((m) => m.outputTokens ?? 0)),
    medianReasoningTokens: median(runs.map((m) => m.reasoningTokens ?? 0)),
    tokensPerPass: tokensPerPass(results, scorer),
    outputTokensPerSec: median(runs.map((m) => m.outputTokensPerSec ?? 0)),
  };
};

/**
 * Compares two runs case by case, for one scorer. The per-case list is the useful part:
 * the same pass rate can hide cases that broke while others got fixed. Cases in only one
 * run are flagged, and so are runs on different datasets. Pure.
 */
export const compareRuns = (a: RunForCompare, b: RunForCompare, scorer: string) => {
  const ta = tally(a.results, scorer);
  const tb = tally(b.results, scorer);
  const ids = [...new Set([...ta.keys(), ...tb.keys()])].toSorted();
  const cases: readonly CaseCompare[] = ids.map((caseId) => {
    const ca = ta.get(caseId) ?? null;
    const cb = tb.get(caseId) ?? null;
    return { caseId, a: ca, b: cb, status: statusOf(ca, cb) };
  });
  return {
    cases,
    a: summarize(a.results, scorer),
    b: summarize(b.results, scorer),
    sameDataset: a.datasetHash !== null && a.datasetHash === b.datasetHash,
  };
};
