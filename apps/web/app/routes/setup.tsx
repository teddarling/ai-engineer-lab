import { CourseBadge } from "@workbench/ui/components/course-badge";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";

export const course = courseMeta("M01", "Setup");

/** /setup: what this device can do, which models to download, and a first generation. */
export default function Setup() {
  const { on } = useCourseMode();
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Setup {on ? <CourseBadge {...course} /> : null}
        </h1>
        <p className="text-muted-foreground">
          What this device can do, and what the course will download.
        </p>
      </header>
    </main>
  );
}
