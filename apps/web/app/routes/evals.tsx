import { SAMPLING_PRESETS } from "@workbench/core/engine";
import {
  chooseRuntime,
  findModel,
  REGISTRY,
  STARTER_MODEL_ID,
  toProfile,
  type ModelEntry,
} from "@workbench/core/models";
import {
  listDeviceProfiles,
  listEvalResults,
  listEvalRuns,
  listReviews,
  listTraces,
} from "@workbench/db";
import {
  loadDataset,
  runEval,
  saveReview,
  summarizeRun,
  seedDataset,
  tallyReviews,
  type EvalCase,
} from "@workbench/evals";
import { sumUsage } from "@workbench/tracing";
import { Button } from "@workbench/ui/components/button";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { detectCapabilities } from "@workbench/browser/capabilities";
import { useRef, useState } from "react";
import { useRevalidator } from "react-router";
import golden from "../../../../data/briefs.golden.json";
import { tierBench } from "~/bench";
import { EvalMatrix, type MatrixCell } from "~/components/eval-matrix";
import { RunHistory, type HistoryRow } from "~/components/run-history";
import { EvalRunPanel } from "~/components/eval-run-panel";
import { ReviewCard, type ReviewItem } from "~/components/review-card";
import { TallyCard } from "~/components/tally-card";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getDb } from "~/database";
import { getTextEngine } from "~/engines";
import { EVAL_CASE_SPAN, runCases } from "~/features/evals/run-golden";
import { scriptPlanJson } from "~/evals/script-plan-json";
import { STRATEGIES, type Strategy } from "~/features/draft/strategies";
import { runVariant, thinksInRun, variantLabel } from "~/features/evals/variant";
import { useDownloadConfirm } from "~/features/useDownloadConfirm";
import { getForceWasm } from "~/force-wasm";
import { getTracer } from "~/tracer";
import type { Route } from "./+types/evals";

export const course = courseMeta("M02", "Evals");

const median = (values: readonly number[]) => {
  const s = values.toSorted((a, b) => a - b);
  return s.length ? (s[Math.floor((s.length - 1) / 2)] ?? 0) : 0;
};

/**
 * Seeds the golden set, then builds the review queue: for each case, its newest
 * eval.case trace (the draft and its tokens) and its newest review.
 */
export async function clientLoader() {
  const loaded = loadDataset(golden);
  if (!loaded.ok) throw new Error(`data/briefs.golden.json: ${loaded.error.message}`); // a bug in the repo
  const db = await getDb();
  await getTracer().flush();
  const datasetId = await seedDataset(db, loaded.value);
  const [traces, reviews, saved, runs] = await Promise.all([
    listTraces(db, 500),
    listReviews(db, datasetId),
    listDeviceProfiles(db),
    listEvalRuns(db),
  ]);
  // The newest finished script-plan-json run per model × strategy, summed up for the matrix.
  // Only this machine's runs: an import is newer, but it isn't a newer run of yours.
  const newest = new Map(
    runs
      .filter((r) => r.name === scriptPlanJson.name && r.status === "done" && r.source === "local")
      .toReversed()
      .map((r) => [`${r.model}|${r.variant}`, r] as const),
  );
  const cells: MatrixCell[] = await Promise.all(
    [...newest.values()].map(async (r) => {
      const summary = summarizeRun(await listEvalResults(db, r.id), "schemaValid");
      return {
        runId: r.id,
        model: findModel(r.model)?.label ?? r.model,
        variant: variantLabel(r.variant),
        passed: `${summary.passed}/${summary.total}`,
        medianTokens: summary.medianTokens,
        tokensPerPass: summary.tokensPerPass,
      };
    }),
  );

  const items: ReviewItem[] = loaded.value.cases.flatMap((c) => {
    const found = traces.find(({ trace, spans }) => {
      const root = spans.find((s) => s.id && !s.parentId);
      const attrs = (root?.attrs ?? {}) as Record<string, unknown>;
      return (
        trace.name === EVAL_CASE_SPAN &&
        attrs["workbench.dataset"] === datasetId &&
        attrs["workbench.case_id"] === c.id
      );
    });
    if (!found) return [];
    const root = found.spans.find((s) => !s.parentId);
    const usage = sumUsage(found.spans);
    const review = reviews.find((r) => r.caseId === c.id);
    return [
      {
        caseId: c.id,
        brief: c.input.brief,
        tags: c.tags,
        notes: c.notes,
        draft: typeof root?.output === "string" ? root.output : "(no draft: see the trace)",
        traceId: found.trace.id,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        durationMs: found.trace.durationMs ?? 0,
        review: review
          ? { verdict: review.verdict, note: review.note, labels: review.labels as string[] }
          : undefined,
      },
    ];
  });
  const facts = await detectCapabilities({ forcedWasm: getForceWasm() });
  return {
    datasetId,
    cases: loaded.value.cases,
    items,
    tally: tallyReviews(reviews.filter((r) => items.some((i) => i.traceId === r.traceId))),
    profile: toProfile({ ...facts, bench: tierBench(saved) }),
    cells,
    // Every stored run, newest first, for picking two to compare.
    history: runs.map((r) => ({
      id: r.id,
      label: `${findModel(r.model)?.label ?? r.model} · ${variantLabel(r.variant)}`,
      detail: `${r.name} · ×${r.repeats} · ${r.status} · ${
        r.source === "reference" ? r.machine : r.startedAt.toLocaleTimeString()
      }`,
    })) satisfies HistoryRow[],
  };
}

const TEXT_MODELS = REGISTRY.filter((m) => m.task === "text-generation");

/** /evals: run the golden set, then review each draft by hand. */
export default function Evals({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const revalidator = useRevalidator();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const { confirmDownload, confirmPrompt } = useDownloadConfirm();
  const { datasetId, cases, items, tally, profile, cells, history } = loaderData;
  const [repeats, setRepeats] = useState(1);
  const [temperature, setTemperature] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [pair, setPair] = useState<{ a: string | null; b: string | null }>({ a: null, b: null });
  const [scoredModel, setScoredModel] = useState<string>(STARTER_MODEL_ID);
  const [strategy, setStrategy] = useState<Strategy>("v2");
  const [scoring, setScoring] = useState<string | null>(null);
  const [scoreError, setScoreError] = useState<string | null>(null);

  /** One stored, code-scored run: this model × this strategy over the golden set. */
  const runScored = async () => {
    const model = findModel(scoredModel) as ModelEntry;
    const choice = chooseRuntime(profile, model);
    const picked = STRATEGIES.find((s) => s.id === strategy) ?? STRATEGIES[0];
    setScoreError(null);
    setScoring(`Loading ${model.label}…`);
    if (!(await confirmDownload(model, choice.dtype))) return setScoring(null);
    const engine = await getTextEngine(model, choice);
    const loaded = await engine.load();
    if (!loaded.ok) {
      setScoring(null); // or the Run button stays disabled until a reload
      return setScoreError(loaded.error.message);
    }
    const thinks = thinksInRun(model, picked.id, thinking);
    await runEval(scriptPlanJson, {
      db: await getDb(),
      tracer: getTracer(),
      context: { engine, strategy: picked, temperature, thinking: thinks },
      run: {
        model: model.id,
        device: choice.device,
        dtype: choice.dtype,
        // The temperature is part of what was tested, so it's part of the variant.
        variant: runVariant(picked.id, { temperature, thinks }),
        tier: profile.recommendedTier,
      },
      repeats,
      onError: (message) => setScoreError(`The run stopped, and isn't scored: ${message}`),
      onCase: (done, total) => setScoring(`${model.label} · ${picked.label}: ${done} of ${total}`),
    });
    setScoring(null);
    await revalidator.revalidate();
  };

  const missing = cases.filter((c) => !items.some((i) => i.caseId === c.id));
  // Before starting: how long 15 drafts take here, from the bench. Each can use the whole budget.
  const tps = profile.bench?.tokensPerSec;
  const estimate = tps
    ? `About ${Math.ceil((cases.length * SAMPLING_PRESETS.draft.maxNewTokens) / tps / 60)} min at most on this device (${tps.toFixed(0)} tokens/sec measured).`
    : "Run the bench on /setup for a time estimate.";

  const run = async (onlyMissing: boolean) => {
    const model = findModel(STARTER_MODEL_ID) as ModelEntry;
    const engine = await getTextEngine(model, chooseRuntime(profile, model));
    const loaded = await engine.load();
    if (!loaded.ok) return;
    const todo: readonly EvalCase[] = onlyMissing ? missing : cases;
    controller.current = new AbortController();
    setProgress({ done: 0, total: todo.length });
    await runCases({
      engine,
      datasetId,
      cases: todo,
      signal: controller.current.signal,
      onProgress: (done) => setProgress({ done, total: todo.length }),
    });
    controller.current = null;
    setProgress(null);
    await revalidator.revalidate();
  };

  const tokens = items.map((i) => i.inputTokens + i.outputTokens);
  const summary = items.length ? (
    <p className="font-mono text-xs text-muted-foreground" data-testid="run-summary">
      {items.length} drafts · {tokens.reduce((a, b) => a + b, 0)} tokens in all · median{" "}
      {median(tokens)} per draft
    </p>
  ) : null;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Evals {badge}
        </h1>
        <p className="text-muted-foreground">
          The same briefs every time, and your verdict on each draft.
        </p>
      </header>
      <div className="grid gap-6 md:grid-cols-2">
        <EvalRunPanel
          dataset={datasetId}
          cases={cases.length}
          missing={missing.length}
          estimate={estimate}
          progress={progress}
          summary={summary}
          onRun={run}
          onCancel={() => controller.current?.abort()}
          badge={badge}
        />
        <TallyCard
          reviewed={tally.reviewed}
          passed={tally.passed}
          total={cases.length}
          labels={tally.labels}
          badge={badge}
        />
      </div>
      <EvalMatrix cells={cells} badge={badge}>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="rounded-md border px-2 py-1"
            value={scoredModel}
            onChange={(e) => setScoredModel(e.target.value)}
            data-testid="scored-model"
          >
            {TEXT_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <select
            className="rounded-md border px-2 py-1"
            value={strategy}
            onChange={(e) => setStrategy(e.target.value as Strategy)}
            data-testid="scored-strategy"
          >
            {STRATEGIES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            className="rounded-md border px-2 py-1"
            value={repeats}
            onChange={(e) => setRepeats(Number(e.target.value))}
            data-testid="scored-repeats"
          >
            <option value={1}>×1</option>
            <option value={3}>×3 repeats</option>
          </select>
          <select
            className="rounded-md border px-2 py-1"
            value={temperature}
            onChange={(e) => setTemperature(Number(e.target.value))}
            data-testid="scored-temperature"
          >
            <option value={0}>temperature 0</option>
            <option value={0.7}>temperature 0.7</option>
          </select>
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={thinking}
              onChange={(e) => setThinking(e.target.checked)}
              data-testid="scored-thinking"
            />
            thinking
          </label>
          <Button
            disabled={scoring !== null}
            onClick={() => void runScored()}
            data-testid="run-scored"
          >
            Run script-plan-json
          </Button>
        </div>
        {scoring ? (
          <p className="font-mono text-xs" data-testid="scoring">
            {scoring}
          </p>
        ) : null}
        {confirmPrompt}
        {scoreError ? (
          <p className="text-destructive" data-testid="score-error">
            {scoreError}
          </p>
        ) : null}
      </EvalMatrix>
      <RunHistory
        rows={history}
        a={pair.a}
        b={pair.b}
        onPick={(side, id) => setPair((p) => ({ ...p, [side]: id }))}
        badge={badge}
      />
      <section className="space-y-4" data-testid="review-queue">
        {items.map((item) => (
          <ReviewCard
            key={item.traceId}
            item={item}
            onSave={async (input) => {
              const saved = await saveReview(await getDb(), {
                ...input,
                traceId: item.traceId,
                datasetId,
                caseId: item.caseId,
              });
              if (!saved.ok) return saved.error.message;
              await revalidator.revalidate();
              return null;
            }}
          />
        ))}
      </section>
    </main>
  );
}
