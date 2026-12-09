import { SPEECH_SAMPLE_RATE, type SttEngine } from "@workbench/core/engine";
import type { Device, Dtype, ModelEntry } from "@workbench/core/models";
import { err, ok } from "@workbench/core/result";
import { ATTR, type Tracer } from "@workbench/tracing";
import type { WorkerClient } from "../worker/client.ts";

/** Which speech model to run, where, and the worker to run it in. */
export interface WorkerSttEngineOptions {
  readonly client: WorkerClient;
  readonly model: ModelEntry;
  readonly device: Device;
  readonly dtype: Dtype;
  readonly tracer: Tracer;
}

/**
 * An SttEngine backed by the speech worker. The same pattern as the text engine: a
 * factory returning functions that close over the worker client. The second time, not
 * a new idea.
 */
export const createWorkerSttEngine = (opts: WorkerSttEngineOptions): SttEngine => {
  const { client, model, device, dtype, tracer } = opts;
  const key = { modelId: model.id, device, dtype };

  const transcribe: SttEngine["transcribe"] = (audio, options = {}) =>
    tracer.span("transcribe", "speech", async (span) => {
      const audioMs = (audio.length / SPEECH_SAMPLE_RATE) * 1000;
      span.set({
        [ATTR.model]: model.id,
        [ATTR.device]: device,
        [ATTR.dtype]: dtype,
        "workbench.audio_ms": Math.round(audioMs),
      });
      const reply = await client.request({
        type: "transcribe",
        ...key,
        audio,
        language: options.language,
      });
      if (!reply.ok) {
        span.fail(reply.error.message);
        return reply;
      }
      if (reply.value.type !== "transcribed") {
        return err({
          code: "unexpected_reply",
          message: `The worker replied with "${reply.value.type}".`,
        });
      }
      const { text, transcribeMs, loadMs } = reply.value;
      span.set({
        "workbench.transcribe_ms": Math.round(transcribeMs),
        [ATTR.loadMs]: Math.round(loadMs),
      });
      span.setOutput(text);
      return ok({ text, audioMs, transcribeMs, device });
    });

  return {
    id: `worker:${model.id}`,
    // Loading is transcribing 0.1 s of silence: it downloads the model the first time and
    // compiles the WebGPU shaders, so the first real transcript isn't slow.
    load: async () => {
      const result = await transcribe(new Float32Array(SPEECH_SAMPLE_RATE / 10));
      return result.ok ? ok({ loadMs: result.value.transcribeMs }) : result;
    },
    transcribe,
    dispose: async () => {},
  };
};
