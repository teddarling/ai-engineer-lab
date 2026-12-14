import { detectCapabilities } from "@workbench/browser/capabilities";
import { REGISTRY, toProfile } from "@workbench/core/models";
import { Button } from "@workbench/ui/components/button";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useState } from "react";
import { FailureGallery, type GalleryItem } from "~/components/failure-gallery";
import { ParseRateChart, type ParseRateRow } from "~/components/parse-rate-chart";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getForceWasm } from "~/force-wasm";
import type { Route } from "./+types/labs.03-json";

export const course = courseMeta("M03", "JSON torture test");

// Every text model in the registry, so anything /setup can download can be compared.
const MODELS = REGISTRY.filter((m) => m.task === "text-generation");

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  // `?engine=scripted` swaps in a scripted engine: the smoke test runs with no model.
  const scripted = new URL(request.url).searchParams.get("engine") === "scripted";
  return { scripted, profile: toProfile(await detectCapabilities({ forcedWasm: getForceWasm() })) };
}

/** Lab 03: JSON torture test. */
export default function Lab03(_props: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const [modelId, setModelId] = useState(MODELS[0]?.id ?? "");
  const [rows] = useState<readonly ParseRateRow[]>([]);
  const gallery: readonly GalleryItem[] = [];

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Lab 03: JSON torture test</h1>
        <p className="text-muted-foreground">
          Ask small models for JSON, watch how they fail, and measure what each fix adds.
        </p>
      </header>

      <ParseRateChart rows={rows} badge={badge}>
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
          <Button data-testid="run-v1" onClick={() => {}}>
            Run the golden set (prompt v1)
          </Button>
        </div>
      </ParseRateChart>

      <FailureGallery items={gallery} badge={badge} />
    </main>
  );
}
