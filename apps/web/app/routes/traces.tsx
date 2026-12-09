import { clearTracesBefore, listTraces } from "@workbench/db";
import { sumUsage } from "@workbench/tracing";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useRevalidator } from "react-router";
import { TraceList, type TraceSummary } from "~/components/trace-list";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getDb } from "~/database";
import { getTracer } from "~/tracer";
import type { Route } from "./+types/traces";

export const course = courseMeta("M01", "Traces");

/** The newest traces, each with its token totals from sumUsage. */
export async function clientLoader(): Promise<{ readonly traces: readonly TraceSummary[] }> {
  // Spans are written in the background. Finish writing them before reading, so the
  // call you just made is in the list.
  await getTracer().flush();
  const rows = await listTraces(await getDb());
  return {
    traces: rows.map(({ trace, spans }) => ({ ...trace, ...sumUsage(spans) })),
  };
}

/** /traces: every model call, newest first. */
export default function Traces({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const revalidator = useRevalidator();
  const clear = async (days: number) => {
    await clearTracesBefore(await getDb(), new Date(Date.now() - days * 86_400_000));
    await revalidator.revalidate();
  };
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Traces {badge}
        </h1>
        <p className="text-muted-foreground">Every model call, with its tokens and speed.</p>
      </header>
      <TraceList traces={loaderData.traces} onClear={clear} badge={badge} />
    </main>
  );
}
