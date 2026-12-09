/**
 * Creates a course branch from the right parent.
 *
 *   pnpm course:module 01 first-model    # module/01-first-model from develop
 *   pnpm course:lesson 01-02 streaming   # lesson/01-02-streaming from the previous lesson (or the module)
 *   pnpm course:lab 01 first-model       # lab/01-first-model from the module's last lesson
 */
import { exitWith, git, localBranches } from "./lib/git.ts";
import {
  labParent,
  lessonParent,
  parseLessonId,
  parseModule,
  parseShortName,
  type Result,
} from "./lib/course.ts";

const [kind, rawId = "", rawName = ""] = process.argv.slice(2);
const unwrap = <T>(r: Result<T>): T => (r.ok ? r.value : exitWith(r.error));

const name = unwrap(parseShortName(rawName));
const branches = localBranches();

const plan = ((): { readonly branch: string; readonly parent: string; readonly next: string } => {
  switch (kind) {
    case "module": {
      const module = unwrap(parseModule(rawId));
      return {
        branch: `module/${module}-${name}`,
        parent: "develop",
        next: `Add module prep, then: pnpm course:tag module-start ${module}`,
      };
    }
    case "lesson": {
      const id = unwrap(parseLessonId(rawId));
      const key = `${id.module}-${id.lesson}`;
      return {
        branch: `lesson/${key}-${name}`,
        parent: unwrap(lessonParent(branches, id)),
        next: `Commit "prep(${key}): …" then "lesson(${key}): …", then: pnpm course:tag lesson ${key}`,
      };
    }
    case "lab": {
      const module = unwrap(parseModule(rawId));
      return {
        branch: `lab/${module}-${name}`,
        parent: unwrap(labParent(branches, module)),
        next: "Add the worksheet and the Playwright smoke test.",
      };
    }
    default:
      return exitWith(`Unknown kind "${kind}". Use module, lesson, or lab.`);
  }
})();

if (branches.includes(plan.branch)) exitWith(`${plan.branch} already exists.`);
git("switch", "-c", plan.branch, plan.parent);
console.log(`✓ Created ${plan.branch} from ${plan.parent}\n  Next: ${plan.next}`);
