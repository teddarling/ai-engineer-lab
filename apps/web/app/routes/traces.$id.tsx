import { loadTrace } from "@workbench/db";
import { sumUsage } from "@workbench/tracing";
import { Link } from "react-router";
import { SpanTree } from "~/components/span-tree";
import { courseMeta } from "~/course-meta";
import { getDb } from "~/database";
import { getTracer } from "~/tracer";
import type { Route } from "./+types/traces.$id";

export const course = courseMeta("M01", "Trace");

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  await getTracer().flush();
  const loaded = await loadTrace(await getDb(), params.id);
  return loaded.ok ? { ...loaded.value, usage: sumUsage(loaded.value.spans) } : null;
}

/** /traces/:id: one trace as a span tree, with totals at the top and Copy as JSON. */
export default function Trace({ loaderData, params }: Route.ComponentProps) {
  if (!loaderData) {
    return (
      <main className="mx-auto max-w-5xl p-8">
        <p>No trace {params.id}.</p>
      </main>
    );
  }
  const { trace, spans, usage } = loaderData;
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <Link to="/traces" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Traces
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{trace.name}</h1>
        <p className="font-mono text-sm text-muted-foreground" data-testid="trace-totals">
          {Math.round(trace.durationMs ?? 0)} ms · {usage.inputTokens} in · {usage.outputTokens} out
          · {usage.reasoningTokens} reasoning · {usage.totalTokens} total tokens
        </p>
      </header>
      <SpanTree spans={spans} copyJson={JSON.stringify({ trace, spans }, null, 2)} />
    </main>
  );
}
