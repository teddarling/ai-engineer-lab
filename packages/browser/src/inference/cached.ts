import { ModelRegistry } from "@huggingface/transformers";
import { weightsKey, type Dtype, type ModelEntry } from "@workbench/core/models";

/** The weights the app ever chooses (see chooseRuntime). */
const CHOSEN: readonly Dtype[] = ["q4", "q4f16"];

/**
 * Which weights are completely in this browser's model cache, as weightsKey()s. It must
 * work offline, so it skips the tokenizer and processor lookups: those ask the Hub about
 * files that aren't cached. A lookup that fails counts as not downloaded.
 */
export const listCachedWeights = async (
  models: readonly ModelEntry[],
): Promise<ReadonlySet<string>> => {
  const candidates = models
    .filter((model) => model.task === "text-generation")
    .flatMap((model) =>
      CHOSEN.filter((dtype) => model.dtypes[dtype]).map((dtype) => ({ id: model.id, dtype })),
    );
  const found = await Promise.all(
    candidates.map(async ({ id, dtype }) => {
      // Both options work at runtime but aren't in is_cached's types, hence the spread.
      const skip: object = { include_tokenizer: false, include_processor: false };
      const cached = await ModelRegistry.is_cached(id, { dtype, ...skip }).catch(() => false);
      return cached ? [weightsKey(id, dtype)] : [];
    }),
  );
  return new Set(found.flat());
};
