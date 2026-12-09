import { courseMeta } from "~/course-meta";
import type { Route } from "./+types/traces.$id";

export const course = courseMeta("M01", "Trace");

/** /traces/:id: one trace as a span tree. */
export default function Trace({ params }: Route.ComponentProps) {
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <h1 className="text-3xl font-semibold tracking-tight">Trace</h1>
      <p className="font-mono text-sm text-muted-foreground">{params.id}</p>
    </main>
  );
}
