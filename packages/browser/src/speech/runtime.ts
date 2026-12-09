import { pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import type { SpeechRuntime } from "../worker/handler.ts";
import { workerError, type RuntimeKey } from "../worker/protocol.ts";

const keyOf = (k: RuntimeKey) => `${k.modelId}|${k.device}|${k.dtype}`;

/**
 * The speech worker's runtime: Transformers.js's automatic-speech-recognition pipeline.
 * It runs in its own worker, apart from text, so a long generation doesn't block it.
 * The model loads on first use, and stays loaded.
 */
export const createSpeechRuntime = (): SpeechRuntime => {
  const loaded = new Map<string, Promise<AutomaticSpeechRecognitionPipeline>>();

  return {
    transcribe: async (request, emit) => {
      const key = keyOf(request);
      const loadStart = performance.now();
      const isNew = !loaded.has(key);
      if (isNew) {
        loaded.set(
          key,
          pipeline("automatic-speech-recognition", request.modelId, {
            device: request.device,
            dtype: request.dtype,
          }) as Promise<AutomaticSpeechRecognitionPipeline>,
        );
      }
      try {
        const transcriber = await (loaded.get(key) as Promise<AutomaticSpeechRecognitionPipeline>);
        const loadMs = isNew ? performance.now() - loadStart : 0;
        const start = performance.now();
        const output = await transcriber(request.audio, {
          language: request.language ?? "en",
          task: "transcribe",
        });
        const text = (
          Array.isArray(output) ? output.map((o) => o.text).join(" ") : output.text
        ).trim();
        emit({
          type: "transcribed",
          requestId: request.requestId,
          text,
          transcribeMs: performance.now() - start,
          loadMs,
        });
      } catch (error) {
        loaded.delete(key);
        emit(
          workerError(
            request.requestId,
            "generate_failed",
            error instanceof Error ? error.message : String(error),
          ),
        );
      }
    },
  };
};
