import type { ChatMessage } from "@workbench/core/engine";
import { err, ok, type Result } from "@workbench/core/result";
import type { WorkerClient } from "../worker/client.ts";
import type { RenderedPrompt } from "../worker/protocol.ts";

/**
 * Asks the worker to render messages with a model's own chat template, and count the
 * tokens. This is the text the model actually reads. It needs only the tokenizer, so it
 * works before (or without) downloading the weights.
 */
export const renderPrompt = async (
  client: WorkerClient,
  modelId: string,
  messages: readonly ChatMessage[],
): Promise<Result<RenderedPrompt>> => {
  const reply = await client.request({ type: "render", modelId, messages: [...messages] });
  if (!reply.ok) return reply;
  return reply.value.type === "rendered"
    ? ok(reply.value.prompt)
    : err({ code: "unexpected_reply", message: `The worker replied with "${reply.value.type}".` });
};
