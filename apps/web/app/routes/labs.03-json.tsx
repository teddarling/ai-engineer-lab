import { detectCapabilities } from "@workbench/browser/capabilities";
import { SAMPLING_PRESETS } from "@workbench/core/engine";
import {
  chooseRuntime,
  findModel,
  REGISTRY,
  toProfile,
  type ModelEntry,
} from "@workbench/core/models";
import { classifyJsonFailure, hasKeys } from "@workbench/core/structured";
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
import { buildJsonMessages, JSON_PROMPT_VERSION } from "~/features/draft/prompts";
import { runEach } from "~/features/evals/run-each";
import { getForceWasm } from "~/force-wasm";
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
  { id: "v1", label: "Prompt v1" },
  { id: "v2", label: "Prompt v2 (schema in the prompt)" },
  { id: "repair", label: "v2 + repair" },
  { id: "retry", label: "v2 + repair + retry" },
] as const;
type Strategy = (typeof STRATEGIES)[number]["id"];

/** Prompt v1 asks for these four keys. Module 03-02 replaces this check with a schema. */
const isPlanShaped = hasKeys(["title", "hook", "beats", "cta"]);

/** One recorded output per failure type, from data/fixtures/json/. */
const GALLERY: readonly GalleryItem[] = (() => {
  const files = import.meta.glob("../../../../data/fixtures/json/*.json", {
    eager: true,
    import: "default",
  });
  const items = Object.values(files).flatMap((raw) => {
    const file = FixtureFileSchema.parse(raw);
    return file.outputs.map((o) => ({
      label: classifyJsonFailure(o.text, isPlanShaped),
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
  const scripted = new URL(request.url).searchParams.get("engine") === "scripted";
  return { scripted, profile: toProfile(await detectCapabilities({ forcedWasm: getForceWasm() })) };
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

  /** Runs the golden set with prompt v1 and counts each reply's failure type. */
  const runV1 = async () => {
    const model = findModel(modelId) as ModelEntry;
    setRunning(`Loading ${model.label}…`); // first, so a second click can't start a second run
    const engine = await getTextEngine(model, chooseRuntime(loaderData.profile, model));
    const loaded = await engine.load();
    if (!loaded.ok) {
      setRunning(null);
      return setLoadError(loaded.error.message);
    }
    const counts: Record<string, number> = {};
    let done = 0;
    await runEach({
      engine,
      datasetId: GOLDEN.id,
      cases: GOLDEN.cases,
      promptVersion: JSON_PROMPT_VERSION,
      messages: (c) => buildJsonMessages(c.input.brief),
      sampling: SAMPLING_PRESETS.extract,
      onCase: (_c, result) => {
        const label = result.ok ? classifyJsonFailure(result.value.text, isPlanShaped) : "not_json";
        counts[label] = (counts[label] ?? 0) + 1;
        setRunning(`${model.label}: ${++done} of ${GOLDEN.cases.length}`);
        const row = { model: model.label, total: done, counts: { ...counts } };
        setRows((rs) => [...rs.filter((r) => r.model !== model.label), row]);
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
          <Button data-testid="run-v1" disabled={running !== null} onClick={() => void runV1()}>
            Run the golden set (prompt v1)
          </Button>
        </div>
        {loadError ? <p className="text-red-600">{loadError}</p> : null}
      </ParseRateChart>

      <FailureGallery items={GALLERY} badge={badge} />
    </main>
  );
}
