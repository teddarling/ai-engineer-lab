import { z } from "zod";
import { DeviceSchema } from "../models/index.ts";

/** Speech-to-text request and result. The engine interface itself arrives in lesson 02-05. */

export const SttOptionsSchema = z.object({
  /** "en", or leave it out to let the model detect the language. */
  language: z.string().optional(),
});
export interface SttOptions extends z.infer<typeof SttOptionsSchema> {}

export const SttResultSchema = z.object({
  text: z.string(),
  /** Length of the audio. */
  audioMs: z.number().min(0),
  /** Time the model took. */
  transcribeMs: z.number().min(0),
  device: DeviceSchema,
});
/** One transcript, with how long the audio was and how long it took. */
export interface SttResult extends z.infer<typeof SttResultSchema> {}
