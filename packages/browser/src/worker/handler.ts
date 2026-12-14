import type { z } from "zod";
import {
  WorkerRequestSchema,
  workerError,
  type Emit,
  type AbortRequest,
  type DisposeRequest,
  type ErrorEvent,
  type GenerateMessage,
  type LoadedModelsRequest,
  type LoadRequest,
  type RenderRequest,
  type TranscribeRequest,
} from "./protocol.ts";

/**
 * The model side of the worker. browser/inference implements it with Transformers.js;
 * tests pass a fake. The worker package never imports Transformers.js itself.
 */
export interface TextRuntime {
  readonly load: (request: LoadRequest, emit: Emit) => Promise<void>;
  readonly generate: (request: GenerateMessage, emit: Emit) => Promise<void>;
  readonly dispose: (request: DisposeRequest, emit: Emit) => Promise<void>;
  readonly render: (request: RenderRequest, emit: Emit) => Promise<void>;
  readonly abort: (request: AbortRequest, emit: Emit) => Promise<void>;
  readonly loadedModels: (request: LoadedModelsRequest, emit: Emit) => Promise<void>;
}

/** The speech side of a worker: browser/speech implements it with Transformers.js. */
export interface SpeechRuntime {
  readonly transcribe: (request: TranscribeRequest, emit: Emit) => Promise<void>;
}

/** Side effects the handler needs, passed in so tests can replace them. */
export interface HandlerDeps {
  /** Keeps the worker busy for `ms` milliseconds. */
  readonly block: (ms: number) => void;
  /** Runs models. Missing in a worker that only answers pings. */
  readonly text?: TextRuntime;
  /** Transcribes speech. Only the speech worker has it. */
  readonly speech?: SpeechRuntime;
}

/** The request id from a message we couldn't parse, if it has one. */
const requestIdOf = (raw: unknown): string | null =>
  typeof raw === "object" && raw !== null && "requestId" in raw && typeof raw.requestId === "string"
    ? raw.requestId
    : null;

const invalidRequest = (raw: unknown, error: z.ZodError): ErrorEvent => ({
  type: "error",
  requestId: requestIdOf(raw),
  error: {
    code: "invalid_request",
    message: "The worker received a message it doesn't understand.",
    issues: error.issues.map((issue) => ({
      path: issue.path.map((p) => (typeof p === "symbol" ? String(p) : p)),
      message: issue.message,
    })),
  },
});

/**
 * Handles one message that arrived in the worker and sends events back through `emit`.
 * A bad message is expected (it's an untyped boundary), so it becomes an error
 * event: a value, not an exception. The worker keeps running.
 *
 * Model requests are async and send several events (progress, then a reply), which
 * is why events go out through `emit` instead of being returned.
 */
export const handleMessage = (raw: unknown, deps: HandlerDeps, emit: Emit): Promise<void> => {
  const parsed = WorkerRequestSchema.safeParse(raw);
  if (!parsed.success) {
    emit(invalidRequest(raw, parsed.error));
    return Promise.resolve();
  }

  const request = parsed.data;
  switch (request.type) {
    case "ping":
      emit({ type: "pong", requestId: request.requestId });
      return Promise.resolve();
    case "block":
      deps.block(request.ms);
      emit({ type: "done", requestId: request.requestId });
      return Promise.resolve();
    case "load":
    case "generate":
    case "dispose":
    case "render":
    case "abort":
    case "loaded-models": {
      if (!deps.text) {
        emit(workerError(request.requestId, "unsupported", "This worker doesn't run models."));
        return Promise.resolve();
      }
      if (request.type === "load") return deps.text.load(request, emit);
      if (request.type === "generate") return deps.text.generate(request, emit);
      if (request.type === "render") return deps.text.render(request, emit);
      if (request.type === "abort") return deps.text.abort(request, emit);
      if (request.type === "loaded-models") return deps.text.loadedModels(request, emit);
      return deps.text.dispose(request, emit);
    }
    case "transcribe":
      if (!deps.speech) {
        emit(
          workerError(request.requestId, "unsupported", "This worker doesn't run speech models."),
        );
        return Promise.resolve();
      }
      return deps.speech.transcribe(request, emit);
  }
};
