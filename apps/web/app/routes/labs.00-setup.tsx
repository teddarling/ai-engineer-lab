import { CourseBadge } from "@workbench/ui/components/course-badge";
import { BadMessagePanel } from "~/components/bad-message-panel";
import { BusyPanel } from "~/components/busy-panel";
import { EnvironmentCard, type Environment } from "~/components/environment-card";
import { PingPanel } from "~/components/ping-panel";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import type { Route } from "./+types/labs.00-setup";

export const course = courseMeta("M00", "Environment");

const toMb = (bytes = 0) => Math.round(bytes / 1_000_000);

/**
 * Runs in the browser only, after the page loads. `navigator` and
 * `crossOriginIsolated` don't exist at build time, so this is the place to read them.
 */
export async function clientLoader(): Promise<Environment> {
  const estimate = await navigator.storage?.estimate?.();
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } })
    .userAgentData?.brands;
  return {
    crossOriginIsolated,
    webgpu: "gpu" in navigator,
    storage: estimate ? { usageMb: toMb(estimate.usage), quotaMb: toMb(estimate.quota) } : null,
    isChrome: brands?.some((b) => b.brand === "Google Chrome") ?? false,
  };
}

/** Lab 00: Hello, worker. Each lesson in Module 00 adds a panel here. */
export default function Lab00({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Lab 00: Hello, worker</h1>
        <p className="text-muted-foreground">
          Check that your setup works, and get a first feel for the boundary every model call will
          cross.
        </p>
      </header>
      <div className="grid gap-6 md:grid-cols-2">
        <EnvironmentCard env={loaderData} badge={on ? <CourseBadge {...course} /> : null} />
        {/* Not wired yet: lesson 00-03 connects these to the worker. */}
        <PingPanel ping={async () => Number.NaN} />
        <BadMessagePanel send={async () => "not connected"} />
        <BusyPanel blockMain={() => {}} blockWorker={async () => {}} />
      </div>
    </main>
  );
}
