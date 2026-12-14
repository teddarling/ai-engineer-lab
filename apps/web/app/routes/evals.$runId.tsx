import { getEvalRun, listEvalResults, type EvalResultRow } from "@workbench/db";
import { EvalMetricsSchema } from "@workbench/evals";
import { Link } from "react-router";
import { courseMeta } from "~/course-meta";
import { getDb } from "~/database";
import type { Route } from "./+types/evals.$runId";

export const course = courseMeta("M03", "Eval run");

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const db = await getDb();
  const [run, results] = await Promise.all([
    getEvalRun(db, params.runId),
    listEvalResults(db, params.runId),
  ]);
  return run ? { run, results } : null;
}

const median = (values: readonly number[]) => {
  const s = values.toSorted((a, b) => a - b);
  return s.length ? (s[Math.floor((s.length - 1) / 2)] ?? 0) : 0;
};

/** Rows of results grouped by case, in case order. */
const byCase = (results: readonly EvalResultRow[]) =>
  Map.groupBy(results, (r) => r.caseId) as Map<string, EvalResultRow[]>;

/** /evals/:runId: one run, case by case, with a summary row per scorer. */
export default function EvalRunPage({ loaderData, params }: Route.ComponentProps) {
  if (!loaderData) {
    return (
      <main className="mx-auto max-w-5xl p-8">
        <p>No eval run {params.runId}.</p>
      </main>
    );
  }
  const { run, results } = loaderData;
  const scorers = [...new Set(results.map((r) => r.scorer))];
  const cases = byCase(results);
  // Metrics are per case, repeated on each scorer's row: read them once per case.
  const metrics = [...cases.values()].flatMap((rows) => {
    const parsed = EvalMetricsSchema.safeParse(rows[0]?.metrics);
    return parsed.success ? [parsed.data] : [];
  });
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-8">
      <header className="space-y-1">
        <Link to="/evals" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Evals
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          {run.name} · {run.variant}
        </h1>
        <p className="font-mono text-sm text-muted-foreground" data-testid="run-meta">
          {run.model} · {run.device} · {run.dtype} · {run.datasetId} · {run.status} · median{" "}
          {median(metrics.map((m) => m.inputTokens + m.outputTokens))} tokens per case
        </p>
      </header>
      <table className="w-full text-sm" data-testid="run-results">
        <thead>
          <tr className="border-b text-left">
            <th className="py-2">Case</th>
            {scorers.map((s) => (
              <th key={s}>{s}</th>
            ))}
            <th>Trace</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b font-medium" data-testid="run-summary">
            <td className="py-2">Pass rate</td>
            {scorers.map((s) => {
              const rows = results.filter((r) => r.scorer === s);
              const passed = rows.filter((r) => r.score >= 1).length;
              return <td key={s}>{rows.length ? `${passed}/${rows.length}` : "—"}</td>;
            })}
            <td />
          </tr>
          {[...cases.entries()].map(([caseId, rows]) => (
            <tr key={caseId} className="border-b align-top">
              <td className="py-2 font-mono">{caseId}</td>
              {scorers.map((s) => {
                // With repeats, a case has one row per repeat: show passes out of repeats.
                const all = rows.filter((x) => x.scorer === s);
                const passed = all.filter((x) => x.score >= 1).length;
                const r = all.find((x) => x.score < 1) ?? all[0];
                const mark = all.length > 1 ? `${passed}/${all.length}` : passed ? "✓" : "✗";
                return (
                  <td key={s} title={r?.note} className={r && r.score < 1 ? "text-red-600" : ""}>
                    {r ? mark : "—"}
                    {r?.note ? (
                      <span className="ml-1 text-xs text-muted-foreground">{r.note}</span>
                    ) : null}
                  </td>
                );
              })}
              <td>
                {rows[0]?.traceId ? (
                  <Link to={`/traces/${rows[0].traceId}`} className="underline underline-offset-4">
                    trace
                  </Link>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
