import { CourseBadge } from "@workbench/ui/components/course-badge";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";

export const course = courseMeta("M02", "Workbench");

/** /workbench: the app. A brief goes in, a draft script comes out. It grows every module. */
export default function Workbench() {
  const { on } = useCourseMode();
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Workbench {on ? <CourseBadge {...course} /> : null}
        </h1>
        <p className="text-muted-foreground">Write a brief, and get a draft video script.</p>
      </header>
    </main>
  );
}
