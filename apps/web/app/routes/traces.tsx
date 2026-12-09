import { CourseBadge } from "@workbench/ui/components/course-badge";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";

export const course = courseMeta("M01", "Traces");

/** /traces: every model call, newest first. */
export default function Traces() {
  const { on } = useCourseMode();
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Traces {on ? <CourseBadge {...course} /> : null}
        </h1>
        <p className="text-muted-foreground">Every model call, with its tokens and speed.</p>
      </header>
    </main>
  );
}
