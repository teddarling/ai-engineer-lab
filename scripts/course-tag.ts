/**
 * Writes course tags. Never tag by hand: these rules keep every tag in the same place.
 *
 *   pnpm course:tag module-start 00   # m00-start on the tip of module/00-*
 *   pnpm course:tag lesson 00-02      # l00-02-start on the last prep(00-02) commit, l00-02-end on the tip
 *   pnpm course:tag module-end 00     # m00-end on develop, after the lab is merged
 */
import { exitWith, git, localBranches } from "./lib/git.ts";
import {
  findLessonBranch,
  findModuleBranch,
  lessonTags,
  parseLessonId,
  parseLog,
  parseModule,
  type Result,
} from "./lib/course.ts";

const [kind, rawId = ""] = process.argv.slice(2);
const unwrap = <T>(r: Result<T>): T => (r.ok ? r.value : exitWith(r.error));
const branches = localBranches();

const tag = (name: string, sha: string): void => {
  git("tag", "--force", name, sha);
  console.log(`✓ ${name} → ${git("log", "-1", "--format=%h %s", sha)}`);
};

switch (kind) {
  case "module-start": {
    const module = unwrap(parseModule(rawId));
    tag(`m${module}-start`, git("rev-parse", unwrap(findModuleBranch(branches, module))));
    break;
  }
  case "lesson": {
    const id = unwrap(parseLessonId(rawId));
    const branch = unwrap(findLessonBranch(branches, id));
    // Only the commits this lesson added on top of its parent.
    const base = `m${id.module}-start`;
    const log = parseLog(git("log", "--format=%H%x09%s", `${base}..${branch}`));
    const tags = unwrap(lessonTags(log, id));
    tag(tags.start.name, tags.start.sha);
    tag(tags.end.name, tags.end.sha);
    break;
  }
  case "module-end": {
    const module = unwrap(parseModule(rawId));
    const subject = git("log", "-1", "--format=%s", "develop");
    if (!subject.includes(`lab/${module}-`))
      exitWith(`develop's tip isn't the merge of lab/${module}-* (got "${subject}").`);
    tag(`m${module}-end`, git("rev-parse", "develop"));
    break;
  }
  default:
    exitWith(`Unknown kind "${kind}". Use module-start, lesson, or module-end.`);
}
