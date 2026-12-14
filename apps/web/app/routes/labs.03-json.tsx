import { detectCapabilities } from "@workbench/browser/capabilities";
import { SAMPLING_PRESETS } from "@workbench/core/engine";
import {
  chooseRuntime,
  findModel,
  REGISTRY,
  toProfile,
  type ModelEntry,
} from "@workbench/core/models";
import { classifyJsonFailure, generateObject } from "@workbench/core/structured";
import { datasetId, FixtureFileSchema, loadDataset } from "@workbench/evals";
import { Button } from "@workbench/ui/components/button";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useState } from "react";
import golden from "../../../../data/briefs.golden.json";
import { FailureGallery, type GalleryItem } from "~/components/failure-gallery";
import { ParseRateChart, type ParseRateRow } from "~/components/parse-rate-chart";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getTextEngine } from "~/engines";
import { buildJsonMessages } from "~/features/draft/prompts";
import { ScriptPlanSchema } from "~/features/draft/script-plan";
import { forEachCase } from "~/features/evals/run-each";
import { getForceWasm } from "~/force-wasm";
import { getTracer } from "~/tracer";
import type { Route } from "./+types/labs.03-json";

export const course = courseMeta("M03", "JSON torture test");

// Every text model in the registry, so anything /setup can download can be compared.
const MODELS = REGISTRY.filter((m) => m.task === "text-generation");
const GOLDEN = (() => {
  const loaded = loadDataset(golden);
  if (!loaded.ok) throw new Error(loaded.error.message); // a bug in the repo's data
  return { id: datasetId(loaded.value), cases: loaded.value.cases };
})();

/** The layers the lab compares, one more at a time. */
const STRATEGIES = [
  { id: "v1", label: "Prompt v1", prompt: "json-v1", strategy: "prompt", retries: 0 },
  {
    id: "v2",
    label: "Prompt v2 (schema in the prompt)",
    prompt: "json-v2",
    strategy: "prompt",
    retries: 0,
  },
  { id: "repair", label: "v2 + repair", prompt: "json-v2", strategy: "repair", retries: 0 },
  { id: "retry", label: "v2 + repair + retry", prompt: "json-v2", strategy: "repair", retries: 2 },
  // The schema moves out of the prompt and into the decoder: fewer input tokens.
  {
    id: "constrained",
    label: "Constrained (prompt v1)",
    prompt: "json-v1",
    strategy: "constrained",
    retries: 0,
  },
] as const;
type Strategy = (typeof STRATEGIES)[number]["id"];

/** Valid means a real ScriptPlan now, not just "has the four keys". */
const isPlan = (value: unknown) => ScriptPlanSchema.safeParse(value).success;

/** One recorded output per failure type, from data/fixtures/json/. */
const GALLERY: readonly GalleryItem[] = (() => {
  const files = import.meta.glob("../../../../data/fixtures/json/*.json", {
    eager: true,
    import: "default",
  });
  const items = Object.values(files).flatMap((raw) => {
    const file = FixtureFileSchema.parse(raw);
    return file.outputs.map((o) => ({
      label: classifyJsonFailure(o.text, isPlan),
      source: file.name,
      caseId: o.caseId,
      text: o.text,
    }));
  });
  const firstOfEach = new Map(
    items
      .filter((i) => i.label !== "ok")
      .map((i) => [i.label, i] as const)
      .toReversed(),
  );
  return [...firstOfEach.values()];
})();

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  // `?engine=scripted` swaps in a scripted engine: the smoke test runs with no model.
  const url = new URL(request.url);
  const scripted = url.searchParams.get("engine") === "scripted";
  // `?cases=5` runs only the first five briefs (the @model test, a quick check).
  const cases = Number(url.searchParams.get("cases")) || GOLDEN.cases.length;
  return {
    scripted,
    cases,
    profile: toProfile(await detectCapabilities({ forcedWasm: getForceWasm() })),
  };
}

/** Lab 03: JSON torture test. */
export default function Lab03({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const [modelId, setModelId] = useState(MODELS[0]?.id ?? "");
  const [strategy, setStrategy] = useState<Strategy>("v1");
  const [rows, setRows] = useState<readonly ParseRateRow[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  /** Runs the golden set with one strategy and counts each case's outcome. */
  const run = async () => {
    const model = findModel(modelId) as ModelEntry;
    const layer = STRATEGIES.find((s) => s.id === strategy) ?? STRATEGIES[0];
    setRunning(`Loading ${model.label}…`); // first, so a second click can't start a second run
    const engine = await getTextEngine(model, chooseRuntime(loaderData.profile, model));
    const loaded = await engine.load();
    if (!loaded.ok) {
      setRunning(null);
      return setLoadError(loaded.error.message);
    }
    const name = `${model.label} · ${layer.label}`;
    const counts: Record<string, number> = {};
    let done = 0;
    let tokens = 0;
    let attempts = 0;
    let decoded = 0; // output tokens after the first, and the time spent writing them
    let decodeMs = 0;
    const cases = GOLDEN.cases.slice(0, loaderData.cases);
    await forEachCase({
      datasetId: GOLDEN.id,
      cases,
      promptVersion: layer.prompt,
      run: async (c, span) => {
        const result = await generateObject(engine, ScriptPlanSchema, {
          messages: buildJsonMessages(c.input.brief, layer.prompt),
          strategy: layer.strategy,
          maxRetries: layer.retries,
          sampling: SAMPLING_PRESETS.extract,
          tracer: getTracer(),
          traceContext: span,
        });
        const last = result.attempts.at(-1)?.text ?? "";
        const label = result.ok ? "ok" : classifyJsonFailure(last, isPlan);
        counts[label] = (counts[label] ?? 0) + 1;
        tokens += result.usage.totalTokens;
        attempts += result.attempts.length;
        for (const a of result.attempts) {
          decoded += a.usage.outputTokens - 1;
          decodeMs += a.durationMs - a.ttftMs;
        }
        done += 1;
        const valid = counts.ok ?? 0;
        setRunning(`${name}: ${done} of ${cases.length}`);
        const speed = decodeMs > 0 ? Math.round((decoded / decodeMs) * 1000) : 0;
        const perPlan = valid ? Math.round(tokens / valid) : "—";
        const stats = `${(attempts / done).toFixed(1)} attempts/case · ${perPlan} tokens per valid plan · ${speed} tokens/sec`;
        const row = { model: `${name} · ${stats}`, total: done, counts: { ...counts } };
        setRows((rs) => [...rs.filter((r) => !r.model.startsWith(name)), row]);
      },
    });
    setRunning(null);
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Lab 03: JSON torture test</h1>
        <p className="text-muted-foreground">
          Ask small models for JSON, watch how they fail, and measure what each fix adds.
        </p>
      </header>

      <ParseRateChart rows={rows} running={running} badge={badge}>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="rounded-md border px-2 py-1"
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
            data-testid="model"
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <select
            className="rounded-md border px-2 py-1"
            value={strategy}
            onChange={(e) => setStrategy(e.target.value as Strategy)}
            data-testid="strategy"
          >
            {STRATEGIES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <Button data-testid="run-v1" disabled={running !== null} onClick={() => void run()}>
            Run the golden set
          </Button>
        </div>
        {loadError ? <p className="text-red-600">{loadError}</p> : null}
      </ParseRateChart>

      <FailureGallery items={GALLERY} badge={badge} />
    </main>
  );
}
