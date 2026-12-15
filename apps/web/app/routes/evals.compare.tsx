import { getEvalRun, listEvalResults } from "@workbench/db";
import { compareRuns, EVERY_SCORER, withEveryScorer } from "@workbench/evals";
import { findModel } from "@workbench/core/models";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useState } from "react";
import { Link } from "react-router";
import { CompareView, type SummaryView } from "~/components/compare-view";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getDb } from "~/database";
import { casesFor } from "~/features/leaderboard/cases";
import type { Route } from "./+types/evals.compare";

export const course = courseMeta("M04", "Compare runs");

/** Both runs and their results, compared on the schemaValid scorer. */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const [a, b] = [url.searchParams.get("a"), url.searchParams.get("b")];
  if (!a || !b) return null;
  const db = await getDb();
  const [runA, runB, resultsA, resultsB] = await Promise.all([
    getEvalRun(db, a),
    getEvalRun(db, b),
    listEvalResults(db, a),
    listEvalResults(db, b),
  ]);
  if (!runA || !runB) return null;
  // From Lab 04: the same briefs and scorer as its leaderboard, so the two agree.
  const scorer = url.searchParams.get("scorer") ?? "schemaValid";
  const smoke = url.searchParams.get("cases") === "smoke";
  const ids = new Set(casesFor(smoke ? "smoke" : "all").map((c) => c.id));
  const scored = (all: typeof resultsA) => {
    const inView = smoke ? all.filter((r) => ids.has(r.caseId)) : all;
    return scorer === EVERY_SCORER ? withEveryScorer(inView) : inView;
  };
  const compared = compareRuns(
    { id: a, datasetHash: runA.datasetHash, results: scored(resultsA) },
    { id: b, datasetHash: runB.datasetHash, results: scored(resultsB) },
    scorer,
  );
  // A trace per case, for the links (the first repeat's).
  const traceOf = (results: typeof resultsA, caseId: string) =>
    results.find((r) => r.caseId === caseId)?.traceId ?? null;
  return {
    runA,
    runB,
    compared,
    scorer,
    smoke,
    traces: Object.fromEntries(
      compared.cases.map((c) => [
        c.caseId,
        [traceOf(resultsA, c.caseId), traceOf(resultsB, c.caseId)],
      ]),
    ),
  };
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
/** Passes out of repeats, or a dash when the case isn't in that run. */
const side = (t: { passed: number; runs: number } | null) => (t ? `${t.passed}/${t.runs}` : "—");

/** /evals/compare?a=…&b=…: two runs side by side, case by case. */
export default function CompareRuns({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const [filter, setFilter] = useState("all");
  if (!loaderData) {
    return (
      <main className="mx-auto max-w-5xl p-8">
        <p>
          Pick two runs on{" "}
          <Link to="/evals" className="underline">
            /evals
          </Link>{" "}
          to compare.
        </p>
      </main>
    );
  }
  const { runA, runB, compared, scorer, smoke, traces } = loaderData;
  const label = (r: typeof runA) =>
    `${findModel(r.model)?.label ?? r.model} · ${r.variant} · ×${r.repeats}${r.machine ? ` · ${r.machine}` : ""}`;
  const view = (s: typeof compared.a, r: typeof runA): SummaryView => ({
    label: label(r),
    passRate: pct(s.passRate),
    medianMs: Math.round(s.medianMs),
    medianInputTokens: s.medianInputTokens,
    medianOutputTokens: s.medianOutputTokens,
    medianReasoningTokens: s.medianReasoningTokens,
    tokensPerPass: s.tokensPerPass,
    outputTokensPerSec: Math.round(s.outputTokensPerSec),
  });
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-8">
      <header className="space-y-1">
        <Link to="/evals" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Evals
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Compare runs</h1>
        <p className="font-mono text-sm text-muted-foreground" data-testid="compare-ids">
          A: {label(runA)} · B: {label(runB)}
        </p>
        <p className="text-sm text-muted-foreground" data-testid="compare-scope">
          Scored by {scorer}, on {smoke ? "the smoke subset" : "every brief in the runs"}.
        </p>
      </header>
      <CompareView
        a={view(compared.a, runA)}
        b={view(compared.b, runB)}
        cases={compared.cases.map((c) => ({
          caseId: c.caseId,
          a: side(c.a),
          b: side(c.b),
          status: c.status,
          traceA: traces[c.caseId]?.[0],
          traceB: traces[c.caseId]?.[1],
        }))}
        filter={filter}
        onFilter={setFilter}
        warning={
          compared.sameDataset
            ? null
            : "These runs used different datasets (or one has no dataset hash). Cases in only one run are marked."
        }
        badge={badge}
      />
    </main>
  );
}
