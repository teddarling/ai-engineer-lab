import { Link } from "react-router";
import { courseMeta } from "~/course-meta";
import type { Route } from "./+types/evals.compare";

export const course = courseMeta("M04", "Compare runs");

/** The run ids to compare, from ?a=…&b=… */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  return { a: url.searchParams.get("a"), b: url.searchParams.get("b") };
}

/** /evals/compare?a=…&b=…: two runs side by side, case by case. Filled in by lesson 04-02. */
export default function CompareRuns({ loaderData }: Route.ComponentProps) {
  const { a, b } = loaderData;
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-8">
      <header className="space-y-1">
        <Link to="/evals" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Evals
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Compare runs</h1>
        <p className="font-mono text-sm text-muted-foreground" data-testid="compare-ids">
          A: {a ?? "—"} · B: {b ?? "—"}
        </p>
      </header>
      <table className="w-full text-sm" data-testid="compare-cases">
        <thead>
          <tr className="border-b text-left">
            <th className="py-2">Case</th>
            <th>A</th>
            <th>B</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody />
      </table>
    </main>
  );
}
