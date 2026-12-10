import { z } from "zod";
import { DeviceSchema } from "../models/index.ts";
import type { Result } from "../result.ts";

/** Speech-to-text: options, result, and the engine interface. */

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

/**
 * A speech-to-text backend: the same shape as TextEngine, for audio. It's in core
 * because a server could implement it too. We'll choose not to: speech is the clearest
 * case for staying in the browser (privacy, no upload wait, no per-minute bill).
 */
export interface SttEngine {
  readonly id: string;
  /** Downloads the model (the first time) and warms it up. */
  readonly load: () => Promise<Result<{ readonly loadMs: number }>>;
  /** 16 kHz mono samples in, text out. The transcript is input to edit, not truth. */
  readonly transcribe: (audio: Float32Array, opts?: SttOptions) => Promise<Result<SttResult>>;
  readonly dispose: () => Promise<void>;
}
