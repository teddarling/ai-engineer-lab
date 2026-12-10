import { createWorkerSttEngine } from "@workbench/browser/speech";
import { createWorkerClient, type WorkerClient } from "@workbench/browser/worker";
import type { SttEngine } from "@workbench/core/engine";
import {
  chooseRuntime,
  findModel,
  type CapabilityProfile,
  type ModelEntry,
} from "@workbench/core/models";
import { getTracer } from "~/tracer";

/** The speech model the course uses for push-to-talk. Module 10's evals may pick another. */
export const SPEECH_MODEL_ID = "onnx-community/whisper-base";

let client: WorkerClient | undefined;
let engine: { readonly key: string; readonly engine: SttEngine } | undefined;

/** The tab's speech worker: a second worker, so transcription never waits for a draft. */
const getSpeechClient = (): WorkerClient => {
  client ??= createWorkerClient(
    new Worker(new URL("./workers/speech.worker.ts", import.meta.url), { type: "module" }),
  );
  return client;
};

/** The speech engine for this device, created on first use (speech loads on demand). */
export const getSttEngine = (profile: CapabilityProfile): SttEngine => {
  const model = findModel(SPEECH_MODEL_ID) as ModelEntry;
  const choice = chooseRuntime(profile, model);
  const key = `${choice.device}|${choice.dtype}`;
  if (engine?.key !== key) {
    engine = {
      key,
      engine: createWorkerSttEngine({
        client: getSpeechClient(),
        model,
        ...choice,
        tracer: getTracer(),
      }),
    };
  }
  return engine.engine;
};

import.meta.hot?.dispose(() => {
  client?.close();
  client = undefined;
  engine = undefined;
});
