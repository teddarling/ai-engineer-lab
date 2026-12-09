import { DeviceSchema, DtypeSchema, TierSchema } from "@workbench/core/models";
import { z } from "zod";

/**
 * Bench results recorded on the course author's machines, so learners can see where
 * their own machine falls. Only measured numbers go in; a machine nobody has run
 * yet is listed with no runs.
 */
export const ReferenceRunSchema = z.object({
  model: z.string(),
  device: DeviceSchema,
  dtype: DtypeSchema,
  tokensPerSec: z.number(),
  ttftMs: z.number(),
  loadMs: z.number().optional(),
});
export interface ReferenceRun extends z.infer<typeof ReferenceRunSchema> {}

export const ReferenceMachineSchema = z.object({
  machine: z.string(),
  tier: TierSchema,
  /** When the runs were recorded, and with which Chrome. */
  recorded: z.string().optional(),
  note: z.string().optional(),
  runs: z.array(ReferenceRunSchema),
});
export interface ReferenceMachine extends z.infer<typeof ReferenceMachineSchema> {}

export const ReferenceFileSchema = z.object({
  bench: z.string(),
  machines: z.array(ReferenceMachineSchema),
});
