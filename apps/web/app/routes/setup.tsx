import { detectCapabilities } from "@workbench/browser/capabilities";
import {
  atReportingCap,
  canDownload,
  chooseRuntime,
  findModel,
  latestTrials,
  modelPack,
  preflight as preflightModel,
  recommendModels,
  REGISTRY,
  STARTER_MODEL_ID,
  toProfile,
  weightsKey,
  withMeasuredDefault,
  type CapabilityProfile,
  type ModelEntry,
  type ModelFit,
} from "@workbench/core/models";
import { listCachedWeights, listLoadedModels, trialLoad } from "@workbench/browser/inference";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useState } from "react";
import { useRevalidator } from "react-router";
import { listDeviceProfiles, saveDeviceProfile } from "@workbench/db";
import { benchAndSave, tierBench } from "~/bench";
import { BenchPanel } from "~/components/bench-panel";
import { CapabilityCard } from "~/components/capability-card";
import { DownloadPanel, type DownloadOutcome } from "~/components/download-panel";
import { GeneratePanel, type GenerateOutcome } from "~/components/generate-panel";
import { ModelPackCard, type PackItem } from "~/components/model-pack-card";
import { ModelPicker, type PickerRow } from "~/components/model-picker";
import { PreflightPanel } from "~/components/preflight-panel";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { measuredRows } from "~/features/leaderboard/measured";
import { getForceWasm, setForceWasm } from "~/force-wasm";
import { getInferenceClient } from "~/inference-client";
import { getDb } from "~/database";
import { disposeTextEngine, getTextEngine } from "~/engines";
import type { Route } from "./+types/setup";

export const course = courseMeta("M01", "Setup");

/** Runs in the browser after the page loads: detection needs navigator, which prerender doesn't have. */
export async function clientLoader() {
  const facts = await detectCapabilities({ forcedWasm: getForceWasm() });
  // The starter model's newest WebGPU bench turns the estimate into a measurement.
  const saved = await listDeviceProfiles(await getDb());
  const bench = tierBench(saved);
  // M04: what's downloaded, and what a trial load proved. Only a trial proves a big model fits.
  const known = { cached: await listCachedWeights(REGISTRY), trials: latestTrials(saved) };
  return {
    profile: toProfile({ ...facts, bench }),
    known,
    measured: await measuredRows(await getDb()),
  };
}

/** After a big download, ask the browser not to evict it when disk space runs low. */
const keepDownloads = async () => void (await navigator.storage.persist?.());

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
    if (loaded.ok) await keepDownloads();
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
  const { profile, known, measured } = loaderData;

  const forceWasm = async (next: boolean) => {
    setForceWasm(next);
    await revalidator.revalidate(); // detect again, with the new setting
  };
  const copyProfile = () => navigator.clipboard.writeText(JSON.stringify(profile, null, 2));

  // The pack for this tier, shown before anything downloads.
  const dtypeFor = (model: ModelEntry) => chooseRuntime(profile, model).dtype;
  const pack = modelPack(profile.recommendedTier, REGISTRY, dtypeFor);
  // Every text model can be downloaded here, except opt-in ones: those go through the picker's confirm.
  const items = REGISTRY.filter((m) => m.task === "text-generation" && !m.optIn).map((m) => {
    const dtype = dtypeFor(m);
    return { id: m.id, label: m.label, dtype, bytes: m.dtypes[dtype] ?? 0 };
  });
  const preflight = (item: PackItem) => {
    const model = findModel(item.id);
    if (!model) return { ok: false, reason: "Unknown model." };
    const cached = known.cached.has(weightsKey(model.id, item.dtype));
    const check = canDownload(model, item.dtype, profile.storage, cached);
    return check.ok ? { ok: true } : { ok: false, reason: check.error.message };
  };

  // The picker: every text model judged for this device, with reasons.
  const fits = withMeasuredDefault(
    recommendModels(profile, REGISTRY, known),
    measured,
    profile.webgpu.available && !profile.forcedWasm ? "webgpu" : "wasm",
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const [pickStatus, setPickStatus] = useState<string | null>(null);
  const rows: PickerRow[] = fits.map((f) => ({
    id: f.model.id,
    label: f.model.label,
    fit: f.fit,
    weights: f.dtype && f.bytes ? `${f.dtype} · ${(f.bytes / 1e9).toFixed(2)} GB` : "",
    reasons: f.reasons,
    isDefault: f.isDefault,
    optIn: f.model.optIn ?? false,
    canTry: f.canTry,
  }));
  /** Loads the chosen model through the switcher: the old model is freed first. */
  const useModel = async (id: string) => {
    const fit = fits.find((f) => f.model.id === id);
    if (!fit?.dtype) return;
    setConfirm(null);
    setChosen(id);
    const device = profile.webgpu.available && !profile.forcedWasm ? "webgpu" : "wasm";
    const engine = await getTextEngine(fit.model, { device, dtype: fit.dtype });
    const started = performance.now();
    const loaded = await engine.load((p) =>
      setPickStatus(
        `Loading ${fit.model.label}: ${Math.round((p.loaded / Math.max(p.total, 1)) * 100)}%`,
      ),
    );
    if (loaded.ok) {
      await keepDownloads();
      await revalidator.revalidate(); // it's downloaded now
    }
    setPickStatus(
      loaded.ok
        ? `${fit.model.label} loaded in ${((performance.now() - started) / 1000).toFixed(1)} s.`
        : `${fit.model.label} didn't load: ${loaded.error.message}`,
    );
  };
  const [trialing, setTrialing] = useState<string | null>(null);
  const chosenFit = fits.find((f) => f.model.id === chosen);
  const check = chosenFit ? preflightModel(chosenFit.model, profile, known) : null;
  /**
   * Loads the model, writes a few tokens, and saves the outcome for this device. The model
   * is an argument: the confirm button is created before `chosen` has updated.
   */
  const trial = async ({ model, dtype, cached }: ModelFit) => {
    if (!dtype) return;
    setConfirm(null);
    setPickStatus(null);
    const device = profile.webgpu.available && !profile.forcedWasm ? "webgpu" : "wasm";
    const choice = { device, dtype } as const;
    setTrialing(`Trial load of ${model.label}…`);
    // Go back to what's really loaded. Any other model could mean a download nobody asked for.
    const live = await listLoadedModels(getInferenceClient());
    const last = live.ok ? live.value.findLast((k) => k.modelId !== model.id) : undefined;
    const lastModel = last && findModel(last.modelId);
    const previous = last && lastModel ? { model: lastModel, choice: last } : undefined;
    const outcome = await trialLoad({
      switchTo: getTextEngine,
      model,
      choice,
      previous,
      onProgress: (loaded, total) =>
        setTrialing(
          `${cached ? "Loading" : "Downloading"} ${model.label}: ${(loaded / 1e9).toFixed(2)} of ${(total / 1e9).toFixed(2)} GB`,
        ),
    });
    if (outcome.ok) await keepDownloads();
    else if (!previous) await disposeTextEngine();
    if (!outcome.ok && outcome.downloadFailed) {
      setPickStatus(`${model.label} didn't download: ${outcome.error} You can try again.`);
    } else {
      await saveDeviceProfile(await getDb(), {
        id: crypto.randomUUID(),
        modelId: model.id,
        ...choice,
        tokensPerSec: outcome.ok ? outcome.tokensPerSec : 0,
        bench: { kind: "trial", outcome },
        profile,
      });
    }
    await revalidator.revalidate();
    setTrialing(null);
  };
  /** An opt-in download, or one the checks advise against, shows its size and room first. */
  const confirmThenTry = (fit: ModelFit) => {
    const ask = fit.model.optIn || fit.fit === "too-big";
    if (!ask || fit.cached || !fit.bytes) return void trial(fit);
    const free = Math.max(profile.storage.quotaBytes - profile.storage.usageBytes, 0);
    const room = atReportingCap(profile.storage)
      ? "Chrome won't say how much room there is beyond 10 GiB, so check your disk first."
      : `This site can store ${(free / 1e9).toFixed(1)} GB more.`;
    setConfirm({
      message: `${fit.model.label} is a ${(fit.bytes / 1e9).toFixed(2)} GB download. ${room} It can take a long time, and it uses that much disk until you clear it.`,
      // Confirming downloads it as a trial load: the only real test that it fits.
      onConfirm: () => void trial(fit),
    });
  };
  const choose = (id: string) => {
    const fit = fits.find((f) => f.model.id === id);
    if (!fit || trialing) return;
    setChosen(id);
    setConfirm(null);
    if (!fit.canTry) return; // nothing to run: only show preflight's reasons
    if (fit.fit === "too-big" || (fit.model.optIn && !fit.cached)) confirmThenTry(fit);
    else void useModel(id);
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
            const model = findModel(STARTER_MODEL_ID) as ModelEntry;
            const outcome = await benchAndSave(model, chooseRuntime(profile, model), profile);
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
      <ModelPicker
        rows={rows}
        chosen={chosen}
        onChoose={choose}
        confirm={confirm}
        status={
          pickStatus ? (
            <p className="font-mono text-xs" data-testid="picker-status">
              {pickStatus}
            </p>
          ) : null
        }
        badge={badge}
      />
      <PreflightPanel
        model={chosenFit?.model.label ?? null}
        status={check?.status ?? null}
        reasons={check?.reasons ?? []}
        canTry={check?.canTry ?? false}
        onTrial={() => chosenFit && confirmThenTry(chosenFit)}
        referenceTo={
          chosenFit?.model.optIn && check?.status === "block" ? "/labs/04-model-ladder" : null
        }
        trialing={trialing}
        badge={badge}
      />
    </main>
  );
}
