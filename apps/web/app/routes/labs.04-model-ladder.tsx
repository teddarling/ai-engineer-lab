import { detectCapabilities } from "@workbench/browser/capabilities";
import { toProfile } from "@workbench/core/models";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { LoadedModelsPanel } from "~/components/loaded-models-panel";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getForceWasm } from "~/force-wasm";
import type { Route } from "./+types/labs.04-model-ladder";

export const course = courseMeta("M04", "Your machine's leaderboard");

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  // `?engine=scripted` swaps in a scripted engine: the smoke test runs with no model.
  const scripted = new URL(request.url).searchParams.get("engine") === "scripted";
  return { scripted, profile: toProfile(await detectCapabilities({ forcedWasm: getForceWasm() })) };
}

/** Lab 04: your machine's leaderboard. */
export default function Lab04(_props: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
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
        rows={[]}
        onLeak={() => {}}
        onSwitch={() => {}}
        onRefresh={() => {}}
        badge={badge}
      />
    </main>
  );
}
