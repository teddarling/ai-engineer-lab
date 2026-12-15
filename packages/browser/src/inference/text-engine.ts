import { generationAttrs, type GenerateChunk, type TextEngine } from "@workbench/core/engine";
import type { Device, Dtype, ModelEntry } from "@workbench/core/models";
import { err, ok } from "@workbench/core/result";
import { ATTR, type Tracer } from "@workbench/tracing";
import type { WorkerClient } from "../worker/client.ts";
import { createQueue } from "./queue.ts";

/** Which model to run, where, and the worker to run it in. */
export interface WorkerTextEngineOptions {
  readonly client: WorkerClient;
  readonly model: ModelEntry;
  readonly device: Device;
  readonly dtype: Dtype;
  /** Every call is traced: the rule from AGENTS.md, enforced here. */
  readonly tracer: Tracer;
}

/** A reply of the wrong type is a bug in the worker, but it's reported, not thrown. */
const unexpected = (type: string) =>
  err({ code: "unexpected_reply", message: `The worker replied with "${type}".` });

/**
 * A TextEngine backed by the inference worker. A factory, not a class: it returns an
 * object of functions that close over the worker client and the model choice.
 * Create one per model and keep it at module scope, outside React.
 */
export const createWorkerTextEngine = (opts: WorkerTextEngineOptions): TextEngine => {
  const { client, model, device, dtype, tracer } = opts;
  const key = { modelId: model.id, device, dtype };
  const contextLength = model.contextLength ?? 2048;
  let ready = false; // loaded already: load() again is a no-op, with no new trace
  let disposed = false; // final: a switch can dispose this engine before its caller loads it
  const modelAttrs = { [ATTR.model]: model.id, [ATTR.device]: device, [ATTR.dtype]: dtype };

  return {
    id: `worker:${model.id}`,
    info: {
      modelId: model.id,
      family: model.family,
      device,
      dtype,
      contextLength,
    },

    load: async (onProgress) => {
      if (disposed) {
        return err({
          code: "disposed",
          message: "Another model was chosen before this one loaded.",
        });
      }
      if (ready) return ok({ loadMs: 0 });
      return tracer.span("load", "app", async (span) => {
        span.set({ ...modelAttrs, "workbench.download_bytes": model.dtypes[dtype] ?? 0 });
        const reply = await client.request(
          { type: "load", ...key, expectedBytes: model.dtypes[dtype] },
          (event) => event.type === "progress" && onProgress?.(event),
        );
        if (!reply.ok) {
          span.fail(reply.error.message);
          return reply;
        }
        if (reply.value.type !== "loaded") return unexpected(reply.value.type);
        span.set({ [ATTR.loadMs]: Math.round(reply.value.loadMs) });
        ready = true;
        return ok({ loadMs: reply.value.loadMs });
      });
    },

    // One "generate" span per call, holding the tokens and speed. The worker's own
    // span arrives as an event and is recorded under it.
    generate: (request) =>
      tracer.span(
        "generate",
        "llm",
        async (span) => {
          span.set(modelAttrs);
          span.setInput(request.messages);
          const reply = await client.request(
            {
              type: "generate",
              ...key,
              request: { ...request, traceContext: { traceId: span.traceId, spanId: span.spanId } },
            },
            (event) => event.type === "span" && tracer.record(event.span),
          );
          if (!reply.ok) {
            span.fail(reply.error.message);
            return reply;
          }
          if (reply.value.type !== "generated") return unexpected(reply.value.type);
          span.set(generationAttrs(reply.value.result, contextLength));
          span.setOutput(reply.value.result.text);
          return ok(reply.value.result);
        },
        request.traceContext,
      ),

    // The same span as generate, but chunks go into a queue the caller reads with
    // `for await`. The span stays open until the stream ends, aborted or not.
    stream: (request, signal) => {
      const chunks = createQueue<GenerateChunk>();
      void tracer.span(
        "generate",
        "llm",
        async (span) => {
          span.set({ ...modelAttrs, "workbench.stream": true });
          span.setInput(request.messages);
          const reply = await client.request(
            {
              type: "generate",
              ...key,
              stream: true,
              request: { ...request, traceContext: { traceId: span.traceId, spanId: span.spanId } },
            },
            (event) => {
              if (event.type === "token") chunks.push({ type: "token", text: event.text });
              if (event.type === "span") tracer.record(event.span);
            },
            signal,
          );
          if (!reply.ok || reply.value.type !== "generated") {
            const message = reply.ok
              ? `The worker replied with "${reply.value.type}".`
              : reply.error.message;
            span.fail(message);
            chunks.push({ type: "error", message });
          } else {
            const { result } = reply.value;
            span.set({
              ...generationAttrs(result, contextLength),
              "workbench.aborted": result.finishReason === "abort",
            });
            span.setOutput(result.text);
            chunks.push({ type: "done", result });
          }
          chunks.end();
        },
        request.traceContext,
      );
      return chunks;
    },

    dispose: async () => {
      disposed = true;
      ready = false;
      await client.request({ type: "dispose", ...key });
    },
  };
};
