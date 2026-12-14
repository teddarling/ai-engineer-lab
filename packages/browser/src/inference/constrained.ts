import type { PreTrainedTokenizer } from "@huggingface/transformers";
import {
  StructuredOutputProcessor,
  type ResponseFormat,
} from "@huggingface/transformers-structured-output";
import type { OutputConstraint } from "@workbench/core/engine";

type JsonSchema = Extract<ResponseFormat, { type: "json_schema" }>["json_schema"];

/** The package's own name for each constraint. */
const toResponseFormat = (constraint: OutputConstraint): ResponseFormat => {
  switch (constraint.type) {
    case "json_schema":
      // Plain JSON after crossing postMessage; the processor checks its keywords itself.
      return { type: "json_schema", json_schema: constraint.schema as JsonSchema };
    case "json_object":
      return { type: "json_object" };
    case "regex":
      return { type: "regex", regex: constraint.regex };
  }
};

/**
 * A logits processor for one generation. At every step the model scores all ~150,000
 * tokens; this sets the score of every token that would break the constraint to -∞, so
 * the model can only pick tokens that keep the output valid.
 *
 * Make a new one per call: it tracks where the output is in the grammar, and reusing it
 * carries that state into the next generation (found in the spike). It throws for
 * schema keywords it can't enforce token by token (`pattern`, `format`).
 */
export const constraintProcessor = (tokenizer: PreTrainedTokenizer, constraint: OutputConstraint) =>
  new StructuredOutputProcessor(tokenizer, toResponseFormat(constraint));
