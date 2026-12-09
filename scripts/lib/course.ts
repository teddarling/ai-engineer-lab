/**
 * Pure helpers for the course branch and tag scripts. Every function here takes
 * plain data (branch names, commit lists) and returns a value, so it can be
 * tested without git. The runners in scripts/*.ts do the git calls.
 */

/** An expected failure, returned as a value instead of thrown. */
export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T>(error: string): Result<T> => ({ ok: false, error });

/** A lesson id like "00-02": module 00, lesson 02. */
export interface LessonId {
  readonly module: string;
  readonly lesson: string;
}

/** One commit, newest first, as printed by `git log --format=%H%x09%s`. */
export interface Commit {
  readonly sha: string;
  readonly subject: string;
}

const TWO_DIGITS = /^\d{2}$/;
const SHORT_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Checks a two-digit module number such as "03". */
export const parseModule = (raw: string): Result<string> =>
  TWO_DIGITS.test(raw) ? ok(raw) : fail(`Module must be two digits, like 03 (got "${raw}").`);

/** Parses "00-02" into its module and lesson numbers. */
export const parseLessonId = (raw: string): Result<LessonId> => {
  const [module = "", lesson = "", ...rest] = raw.split("-");
  return TWO_DIGITS.test(module) && TWO_DIGITS.test(lesson) && rest.length === 0
    ? ok({ module, lesson })
    : fail(`Lesson id must look like 02-03 (got "${raw}").`);
};

/** Checks a short kebab-case name such as "first-model". */
export const parseShortName = (raw: string): Result<string> =>
  SHORT_NAME.test(raw)
    ? ok(raw)
    : fail(`Short name must be kebab-case, like first-model (got "${raw}").`);

/** Formats a lesson id back to "nn-mm". */
export const lessonKey = (id: LessonId): string => `${id.module}-${id.lesson}`;

/** Finds the one branch that starts with a prefix, such as "module/03-". */
const findOne = (branches: readonly string[], prefix: string, label: string): Result<string> => {
  const matches = branches.filter((b) => b.startsWith(prefix));
  if (matches.length === 1) return ok(matches[0] as string);
  return matches.length === 0
    ? fail(`No ${label} branch found (looked for ${prefix}*).`)
    : fail(`More than one ${label} branch: ${matches.join(", ")}.`);
};

/** The module's start branch, `module/<nn>-<name>`. */
export const findModuleBranch = (branches: readonly string[], module: string): Result<string> =>
  findOne(branches, `module/${module}-`, `module ${module}`);

/** A lesson's branch, `lesson/<nn>-<mm>-<name>`. */
export const findLessonBranch = (branches: readonly string[], id: LessonId): Result<string> =>
  findOne(branches, `lesson/${lessonKey(id)}-`, `lesson ${lessonKey(id)}`);

/**
 * The branch a new lesson starts from: the module branch for lesson 01,
 * otherwise the previous lesson's branch.
 */
export const lessonParent = (branches: readonly string[], id: LessonId): Result<string> => {
  const previous = Number(id.lesson) - 1;
  if (previous === 0) return findModuleBranch(branches, id.module);
  return findLessonBranch(branches, {
    module: id.module,
    lesson: String(previous).padStart(2, "0"),
  });
};

/** The module's last lesson branch, which its lab starts from. */
export const labParent = (branches: readonly string[], module: string): Result<string> => {
  const lessons = branches.filter((b) => b.startsWith(`lesson/${module}-`)).toSorted();
  const last = lessons.at(-1);
  return last ? ok(last) : fail(`Module ${module} has no lesson branches yet.`);
};

/**
 * The two tags for a finished lesson. The start tag goes on the newest
 * `prep(nn-mm)` commit (where the teaching diff begins); the end tag goes on the tip.
 * `commits` is the lesson branch's own history, newest first.
 */
export const lessonTags = (
  commits: readonly Commit[],
  id: LessonId,
): Result<{
  readonly start: { readonly name: string; readonly sha: string };
  readonly end: { readonly name: string; readonly sha: string };
}> => {
  const key = lessonKey(id);
  const tip = commits[0];
  if (!tip) return fail(`Lesson ${key} has no commits.`);
  const prep = commits.find((c) => c.subject.startsWith(`prep(${key}):`));
  if (!prep) return fail(`No "prep(${key}): …" commit found on the lesson branch.`);
  if (!tip.subject.startsWith(`lesson(${key}):`)) {
    return fail(`The branch tip should be a "lesson(${key}): …" commit (got "${tip.subject}").`);
  }
  return ok({
    start: { name: `l${key}-start`, sha: prep.sha },
    end: { name: `l${key}-end`, sha: tip.sha },
  });
};

/** Parses `git log --format=%H%x09%s` output into commits. */
export const parseLog = (text: string): readonly Commit[] =>
  text
    .split("\n")
    .filter((line) => line.includes("\t"))
    .map((line) => {
      const [sha = "", ...subject] = line.split("\t");
      return { sha, subject: subject.join("\t") };
    });
