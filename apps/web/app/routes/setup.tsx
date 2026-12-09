import { detectCapabilities } from "@workbench/browser/capabilities";
import { runBench } from "@workbench/core/engine";
import {
  canDownload,
  chooseRuntime,
  findModel,
  modelPack,
  REGISTRY,
  STARTER_MODEL_ID,
  toProfile,
  type CapabilityProfile,
  type ModelEntry,
} from "@workbench/core/models";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useRevalidator } from "react-router";
import { listDeviceProfiles, saveDeviceProfile } from "@workbench/db";
import { BenchPanel, type BenchOutcome } from "~/components/bench-panel";
import { CapabilityCard } from "~/components/capability-card";
import { DownloadPanel, type DownloadOutcome } from "~/components/download-panel";
import { GeneratePanel, type GenerateOutcome } from "~/components/generate-panel";
import { ModelPackCard, type PackItem } from "~/components/model-pack-card";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getForceWasm, setForceWasm } from "~/force-wasm";
import { getDb } from "~/database";
import { disposeTextEngine, getTextEngine } from "~/engines";
import { getTracer } from "~/tracer";
import type { Route } from "./+types/setup";

export const course = courseMeta("M01", "Setup");

/** Runs in the browser after the page loads: detection needs navigator, which prerender doesn't have. */
export async function clientLoader() {
  const facts = await detectCapabilities({ forcedWasm: getForceWasm() });
  // The newest WebGPU bench on this machine turns the estimate into a measurement.
  const [latest] = (await listDeviceProfiles(await getDb())).filter((p) => p.device === "webgpu");
  const bench = latest
    ? {
        model: latest.modelId,
        device: "webgpu" as const,
        dtype: latest.dtype,
        tokensPerSec: latest.tokensPerSec,
      }
    : undefined;
  return { profile: toProfile({ ...facts, bench }) };
}

/**
 * Runs the bench on the starter model, in one trace, and saves the result for this
 * device. The span is written first, because the saved row links to its trace.
 */
const bench = (profile: CapabilityProfile) => async (): Promise<BenchOutcome> => {
  const model = findModel(STARTER_MODEL_ID) as ModelEntry;
  const choice = chooseRuntime(profile, model);
  const engine = await getTextEngine(model, choice);
  const loaded = await engine.load();
  if (!loaded.ok) return loaded;

  const tracer = getTracer();
  const outcome = await tracer.span("bench", "app", async (span) => {
    const report = await runBench(engine, { traceContext: span });
    if (!report.ok) span.fail(report.error.message);
    else span.set({ "workbench.bench.median_tokens_per_sec": report.value.medianTokensPerSec });
    return { report, traceId: span.traceId };
  });
  await tracer.flush();
  if (!outcome.report.ok) return outcome.report;

  await saveDeviceProfile(await getDb(), {
    id: outcome.traceId,
    modelId: model.id,
    device: choice.device,
    dtype: choice.dtype,
    tokensPerSec: outcome.report.value.medianTokensPerSec,
    bench: outcome.report.value,
    profile,
    traceId: outcome.traceId,
  });
  return { ok: true, value: { ...outcome.report.value, traceId: outcome.traceId } };
};

/** Loads a model through the tab's text engine, passing progress events to the bar. */
const download =
  (profile: CapabilityProfile) =>
  async (
    item: PackItem,
    onProgress: (loaded: number, total: number) => void,
  ): Promise<DownloadOutcome> => {
    const model = findModel(item.id);
    if (!model) return { ok: false, error: { message: "Unknown model." } };
    const engine = await getTextEngine(model, chooseRuntime(profile, model));
    const loaded = await engine.load((p) => onProgress(p.loaded, p.total));
    // After the first big download, ask the browser not to evict it when disk space runs low.
    if (loaded.ok) await navigator.storage.persist?.();
    return loaded;
  };

/**
 * Generates with the starter model. If WebGPU fails to load, it retries on WASM and
 * says so: the failure is a value, and the caller decides what to do with it.
 */
const generate =
  (profile: CapabilityProfile) =>
  async (prompt: string): Promise<GenerateOutcome> => {
    const model = findModel(STARTER_MODEL_ID) as ModelEntry;
    let choice = chooseRuntime(profile, model);
    let engine = await getTextEngine(model, choice);
    let loaded = await engine.load();
    let ranOn: string = choice.device;
    if (!loaded.ok && choice.device === "webgpu") {
      choice = { device: "wasm", dtype: "q4" };
      engine = await getTextEngine(model, choice);
      ranOn = `wasm (WebGPU failed: ${loaded.error.message})`;
      loaded = await engine.load();
    }
    if (!loaded.ok) return loaded;

    const result = await engine.generate({
      messages: [{ role: "user", content: prompt }],
      sampling: { maxNewTokens: 128 },
    });
    return result.ok ? { ok: true, value: { ...result.value, ranOn } } : result;
  };

/** /setup: what this device can do, which models to download, and a first generation. */
export default function Setup({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const revalidator = useRevalidator();
  const { profile } = loaderData;

  const forceWasm = async (next: boolean) => {
    setForceWasm(next);
    await revalidator.revalidate(); // detect again, with the new setting
  };
  const copyProfile = () => navigator.clipboard.writeText(JSON.stringify(profile, null, 2));

  // The pack for this tier, shown before anything downloads.
  const dtypeFor = (model: ModelEntry) => chooseRuntime(profile, model).dtype;
  const pack = modelPack(profile.recommendedTier, REGISTRY, dtypeFor);
  // Every text model can be downloaded here, not just the pack.
  const items = REGISTRY.filter((m) => m.task === "text-generation").map((m) => {
    const dtype = dtypeFor(m);
    return { id: m.id, label: m.label, dtype, bytes: m.dtypes[dtype] ?? 0 };
  });
  const preflight = (item: PackItem) => {
    const model = findModel(item.id);
    if (!model) return { ok: false, reason: "Unknown model." };
    const check = canDownload(model, item.dtype, profile.storage);
    return check.ok ? { ok: true } : { ok: false, reason: check.error.message };
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Setup {badge}
        </h1>
        <p className="text-muted-foreground">
          What this device can do, and what the course will download.
        </p>
      </header>
      <div className="grid gap-6 md:grid-cols-2">
        <CapabilityCard
          profile={profile}
          measured={profile.bench !== undefined}
          onForceWasmChange={forceWasm}
          onCopy={copyProfile}
          badge={badge}
        />
        <ModelPackCard
          tier={profile.recommendedTier}
          items={pack.models}
          totalBytes={pack.totalBytes}
          badge={badge}
        />
        <DownloadPanel
          items={items}
          preflight={preflight}
          download={download(profile)}
          badge={badge}
        />
        <BenchPanel
          label={findModel(STARTER_MODEL_ID)?.label ?? STARTER_MODEL_ID}
          run={async () => {
            const outcome = await bench(profile)();
            await revalidator.revalidate(); // show the measured tier
            return outcome;
          }}
          badge={badge}
        />
        <GeneratePanel
          model={findModel(STARTER_MODEL_ID)?.label ?? STARTER_MODEL_ID}
          generate={generate(profile)}
          dispose={disposeTextEngine}
          badge={badge}
        />
      </div>
    </main>
  );
}
