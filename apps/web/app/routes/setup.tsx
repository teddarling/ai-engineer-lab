import { detectCapabilities } from "@workbench/browser/capabilities";
import {
  canDownload,
  findModel,
  modelPack,
  REGISTRY,
  toProfile,
  type CapabilityProfile,
  type Dtype,
  type ModelEntry,
} from "@workbench/core/models";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useRevalidator } from "react-router";
import { CapabilityCard } from "~/components/capability-card";
import { DownloadPanel, type DownloadOutcome } from "~/components/download-panel";
import { ModelPackCard, type PackItem } from "~/components/model-pack-card";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getForceWasm, setForceWasm } from "~/force-wasm";
import { getInferenceClient } from "~/inference-client";
import type { Route } from "./+types/setup";

export const course = courseMeta("M01", "Setup");

/** Runs in the browser after the page loads: detection needs navigator, which prerender doesn't have. */
export async function clientLoader() {
  const facts = await detectCapabilities({ forcedWasm: getForceWasm() });
  return { profile: toProfile(facts) };
}

/** q4f16 when the GPU has shader-f16, otherwise q4. Lesson 01-03 adds the device choice. */
const dtypeFor =
  (profile: CapabilityProfile) =>
  (model: ModelEntry): Dtype =>
    profile.webgpu.shaderF16 && !profile.forcedWasm && model.dtypes.q4f16 ? "q4f16" : "q4";

const deviceFor = (profile: CapabilityProfile) =>
  profile.webgpu.available && !profile.forcedWasm ? "webgpu" : "wasm";

/** Asks the worker to download and load a model, passing progress events to the bar. */
const download =
  (profile: CapabilityProfile) =>
  async (
    item: PackItem,
    onProgress: (loaded: number, total: number) => void,
  ): Promise<DownloadOutcome> => {
    const reply = await getInferenceClient().request(
      {
        type: "load",
        modelId: item.id,
        device: deviceFor(profile),
        dtype: item.dtype,
        expectedBytes: item.bytes,
      },
      (event) => event.type === "progress" && onProgress(event.loaded, event.total),
    );
    if (!reply.ok) return reply;
    // After the first big download, ask the browser not to evict it when disk space runs low.
    await navigator.storage.persist?.();
    return reply.value.type === "loaded"
      ? { ok: true, value: { loadMs: reply.value.loadMs } }
      : { ok: false, error: { message: `Unexpected reply: ${reply.value.type}` } };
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
  const pack = modelPack(profile.recommendedTier, REGISTRY, dtypeFor(profile));
  // Every text model can be downloaded here, not just the pack.
  const items = REGISTRY.filter((m) => m.task === "text-generation").map((m) => {
    const dtype = dtypeFor(profile)(m);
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
          measured={false}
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
      </div>
    </main>
  );
}
