import type { ChatMessage, GenerateRequest, SamplingParams } from "@workbench/core/engine";
import { SAMPLING_PRESETS } from "@workbench/core/engine";
import { STARTER_MODEL_ID } from "@workbench/core/models";
import { DRAFT_SYSTEM_PROMPT } from "~/features/draft/prompts";

/** One playground column: a system prompt, a model, and how it samples. */
export interface ColumnSettings {
  readonly system: string;
  readonly modelId: string;
  readonly sampling: Required<
    Pick<SamplingParams, "temperature" | "topP" | "maxNewTokens" | "repetitionPenalty">
  >;
  readonly thinking: boolean;
}

export const DEFAULT_COLUMN: ColumnSettings = {
  system: DRAFT_SYSTEM_PROMPT,
  modelId: STARTER_MODEL_ID,
  sampling: { ...SAMPLING_PRESETS.draft },
  thinking: false,
};

/** The messages a column sends for a brief. */
export const columnMessages = (settings: ColumnSettings, brief: string): ChatMessage[] => [
  { role: "system", content: settings.system },
  { role: "user", content: brief.trim() },
];

/** The engine request for one run of a column. */
export const columnRequest = (settings: ColumnSettings, brief: string): GenerateRequest => ({
  messages: columnMessages(settings, brief),
  sampling: settings.sampling,
  thinking: settings.thinking,
});
