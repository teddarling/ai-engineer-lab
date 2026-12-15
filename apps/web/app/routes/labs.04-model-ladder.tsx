import { detectCapabilities } from "@workbench/browser/capabilities";
import {
  createWorkerTextEngine,
  listCachedWeights,
  listLoadedModels,
} from "@workbench/browser/inference";
import {
  findModel,
  recommendModels,
  REGISTRY,
  toProfile,
  type ModelEntry,
} from "@workbench/core/models";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useState } from "react";
import { LoadedModelsPanel, type LoadedRow } from "~/components/loaded-models-panel";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getTextEngine } from "~/engines";
import { getForceWasm } from "~/force-wasm";
import { getInferenceClient } from "~/inference-client";
import { getTracer } from "~/tracer";
import type { Route } from "./+types/labs.04-model-ladder";

export const course = courseMeta("M04", "Your machine's leaderboard");

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  // `?engine=scripted` swaps in a scripted engine: the smoke test runs with no model.
  const scripted = new URL(request.url).searchParams.get("engine") === "scripted";
  const profile = toProfile(await detectCapabilities({ forcedWasm: getForceWasm() }));
  return { scripted, profile, cached: await listCachedWeights(REGISTRY) };
}

/** Lab 04: your machine's leaderboard. */
export default function Lab04({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const { profile, cached } = loaderData;
  // The small models that fit well, to switch between (no big downloads for a memory demo).
  const cycle = recommendModels(profile, REGISTRY, { cached }).filter(
    (f) => f.fit === "good" && (f.bytes ?? 0) < 1.5e9,
  );
  const [next, setNext] = useState(0);
  const [loaded, setLoaded] = useState<readonly LoadedRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const refresh = async () => {
    const models = await listLoadedModels(getInferenceClient());
    if (!models.ok) return setBusy(models.error.message);
    setLoaded(
      models.value.map((k) => {
        const m = findModel(k.modelId);
        return {
          label: m?.label ?? k.modelId,
          weights: `${k.dtype} on ${k.device}`,
          bytes: m?.dtypes[k.dtype] ?? 0,
        };
      }),
    );
  };
  const take = () => {
    const fit = cycle[next % Math.max(cycle.length, 1)];
    setNext((n) => n + 1);
    const device = profile.webgpu.available && !profile.forcedWasm ? "webgpu" : "wasm";
    return fit?.dtype
      ? { model: fit.model as ModelEntry, choice: { device, dtype: fit.dtype } as const }
      : null;
  };

  /** The bug: a new engine for each model, and the old one never disposed. */
  const leak = async () => {
    const pick = take();
    if (!pick) return;
    setBusy(`Loading ${pick.model.label} without disposing the last one…`);
    const engine = createWorkerTextEngine({
      client: getInferenceClient(),
      model: pick.model,
      ...pick.choice,
      tracer: getTracer(),
    });
    await engine.load();
    setBusy(null);
    await refresh();
  };

  /** The fix: the switcher disposes the current model before loading the next. */
  const switchModel = async () => {
    const pick = take();
    if (!pick) return;
    setBusy(`Switching to ${pick.model.label}…`);
    const engine = await getTextEngine(pick.model, pick.choice);
    await engine.load();
    const reply = await engine.generate({
      messages: [{ role: "user", content: "Say hello in five words." }],
      sampling: { maxNewTokens: 24 },
    });
    setSaid(reply.ok ? `${pick.model.label}: ${reply.value.text}` : reply.error.message);
    setBusy(null);
    await refresh();
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">
          Lab 04: Your machine's leaderboard
        </h1>
        <p className="text-muted-foreground">
          Every model this machine can run, measured on the same eval: quality, tokens, and speed.
        </p>
      </header>
      <LoadedModelsPanel
        rows={loaded}
        onLeak={() => void leak()}
        onSwitch={() => void switchModel()}
        onRefresh={() => void refresh()}
        busy={busy}
        badge={badge}
      />
      <p className="text-xs text-muted-foreground">
        Leaked models stay until the worker goes away: reload the page to start a fresh one.
      </p>
      {said ? (
        <p className="font-mono text-xs" data-testid="switch-said">
          {said}
        </p>
      ) : null}
    </main>
  );
}
