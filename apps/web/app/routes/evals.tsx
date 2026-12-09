import { CourseBadge } from "@workbench/ui/components/course-badge";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";

export const course = courseMeta("M02", "Evals");

/** /evals: run the golden set, then review each draft by hand. */
export default function Evals() {
  const { on } = useCourseMode();
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Evals {on ? <CourseBadge {...course} /> : null}
        </h1>
        <p className="text-muted-foreground">
          The same briefs every time, and your verdict on each draft.
        </p>
      </header>
    </main>
  );
}
