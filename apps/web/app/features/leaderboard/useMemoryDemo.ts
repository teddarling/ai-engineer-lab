import { createWorkerTextEngine, listLoadedModels } from "@workbench/browser/inference";
import {
  findModel,
  recommendModels,
  REGISTRY,
  type CapabilityProfile,
  type KnownOnDevice,
  type ModelEntry,
} from "@workbench/core/models";
import { useState } from "react";
import type { LoadedRow } from "~/components/loaded-models-panel";
import { getTextEngine } from "~/engines";
import { getInferenceClient } from "~/inference-client";
import { getTracer } from "~/tracer";

/** Lesson 04-01's demo: models kept loaded, against loaded as needed. */
export const useMemoryDemo = (profile: CapabilityProfile, known: KnownOnDevice) => {
  // The small models that fit well, to switch between (no big downloads for a memory demo).
  const cycle = recommendModels(profile, REGISTRY, known).filter(
    (f) => f.fit === "good" && (f.bytes ?? 0) < 1.5e9,
  );
  const [next, setNext] = useState(0);
  const [rows, setRows] = useState<readonly LoadedRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const refresh = async () => {
    const models = await listLoadedModels(getInferenceClient());
    if (!models.ok) return setSaid(models.error.message);
    setRows(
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

  return { rows, busy, said, refresh, leak, switchModel };
};
