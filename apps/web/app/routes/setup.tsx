import { detectCapabilities } from "@workbench/browser/capabilities";
import { toProfile } from "@workbench/core/models";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useRevalidator } from "react-router";
import { CapabilityCard } from "~/components/capability-card";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getForceWasm, setForceWasm } from "~/force-wasm";
import type { Route } from "./+types/setup";

export const course = courseMeta("M01", "Setup");

/** Runs in the browser after the page loads: detection needs navigator, which prerender doesn't have. */
export async function clientLoader() {
  const facts = await detectCapabilities({ forcedWasm: getForceWasm() });
  return { profile: toProfile(facts) };
}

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
      </div>
    </main>
  );
}
