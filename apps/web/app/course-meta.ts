import { z } from "zod";

/**
 * Course mode: every route and panel says which module added it. When Course mode
 * is on, each one shows a small badge ("M03") that links to that module's lab, so
 * you can see where your code ended up in the finished app.
 */

/** Each module's lab page, by module id. */
export const MODULE_LABS = {
  M00: "/labs/00-setup",
  M01: "/labs/01-first-model",
  M02: "/labs/02-prompts-streaming",
  M03: "/labs/03-json",
  M04: "/labs/04-model-ladder",
  M05: "/labs/05-tools-loop",
  M06: "/labs/06-rag",
  M07: "/labs/07-ai-sdk",
  M08: "/labs/08-memory",
  M09: "/labs/09-checkpoints",
  M10: "/labs/10-speech-router",
  M11: "/labs/11-orchestrator",
  M12: "/labs/12-capstone",
} as const;

export const ModuleIdSchema = z.enum(Object.keys(MODULE_LABS) as [keyof typeof MODULE_LABS]);
export type ModuleId = z.infer<typeof ModuleIdSchema>;

export const CourseMetaSchema = z.object({
  module: ModuleIdSchema,
  label: z.string().min(1),
  href: z.string(),
});
/** Which module added a panel, and where to read about it. */
export interface CourseMeta extends z.infer<typeof CourseMetaSchema> {}

/**
 * Tags a route or panel with the module that added it:
 * `export const course = courseMeta("M03", "Plan cards")`.
 * An unknown module id is a bug in the app, so it throws.
 */
export const courseMeta = (module: string, label: string): CourseMeta => {
  const id = ModuleIdSchema.parse(module);
  return Object.freeze(CourseMetaSchema.parse({ module: id, label, href: MODULE_LABS[id] }));
};
