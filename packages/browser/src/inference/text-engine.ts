import type { TextEngine } from "@workbench/core/engine";
import type { Device, Dtype, ModelEntry } from "@workbench/core/models";
import { err, ok } from "@workbench/core/result";
import type { WorkerClient } from "../worker/client.ts";

/** Which model to run, where, and the worker to run it in. */
export interface WorkerTextEngineOptions {
  readonly client: WorkerClient;
  readonly model: ModelEntry;
  readonly device: Device;
  readonly dtype: Dtype;
}

/**
 * A TextEngine backed by the inference worker. A factory, not a class: it returns an
 * object of functions that close over the worker client and the model choice.
 * Create one per model and keep it at module scope, outside React.
 */
export const createWorkerTextEngine = (opts: WorkerTextEngineOptions): TextEngine => {
  const { client, model, device, dtype } = opts;
  const key = { modelId: model.id, device, dtype };

  return {
    id: `worker:${model.id}`,
    info: {
      modelId: model.id,
      family: model.family,
      device,
      dtype,
      contextLength: model.contextLength ?? 2048,
    },

    load: async (onProgress) => {
      const reply = await client.request(
        { type: "load", ...key, expectedBytes: model.dtypes[dtype] },
        (event) => event.type === "progress" && onProgress?.(event),
      );
      if (!reply.ok) return reply;
      return reply.value.type === "loaded"
        ? ok({ loadMs: reply.value.loadMs })
        : err({ code: "unexpected_reply", message: `Got "${reply.value.type}" for load.` });
    },

    generate: async (request) => {
      const reply = await client.request({ type: "generate", ...key, request });
      if (!reply.ok) return reply;
      return reply.value.type === "generated"
        ? ok(reply.value.result)
        : err({ code: "unexpected_reply", message: `Got "${reply.value.type}" for generate.` });
    },

    dispose: async () => {
      await client.request({ type: "dispose", ...key });
    },
  };
};
