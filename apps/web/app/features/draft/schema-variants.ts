import { z } from "zod";
import { BeatSchema, ScriptPlanSchema } from "./script-plan";

/** Lab 03's schema picker: the contract, a stricter one, and one constrained decoding can't enforce. */
export const SCHEMA_VARIANTS = [
  { id: "normal", label: "ScriptPlanSchema", schema: ScriptPlanSchema },
  {
    id: "stricter",
    label: "Stricter (hook ≤ 60 chars, 3–5 beats)",
    schema: ScriptPlanSchema.extend({
      hook: z.string().min(5).max(60),
      beats: z.array(BeatSchema).min(3).max(5),
    }),
  },
  {
    id: "pattern",
    label: "With a pattern (title starts with a capital)",
    schema: ScriptPlanSchema.extend({ title: z.string().regex(/^[A-Z]/) }),
  },
] as const;
export type SchemaVariant = (typeof SCHEMA_VARIANTS)[number]["id"];
