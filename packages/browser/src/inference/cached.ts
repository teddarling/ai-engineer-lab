import { env, ModelRegistry } from "@huggingface/transformers";
import { weightsKey, type Dtype, type ModelEntry } from "@workbench/core/models";

/** The weights a learner can pick: the ones chooseRuntime picks, and q8 from the labs. */
const CHOSEN: readonly Dtype[] = ["q4", "q4f16", "q8"];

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

/**
 * Deletes one dtype's weight files from the browser's cache. Not clear_cache(): it also
 * removes config.json, and then every other dtype of the model reads as not downloaded.
 */
export const deleteCachedWeights = async (modelId: string, dtype: Dtype): Promise<void> => {
  const files = await ModelRegistry.get_model_files(modelId, { dtype });
  const weights = files.filter((file) => file.startsWith("onnx/"));
  const cache = await caches.open(env.cacheKey);
  const ours = (url: string) =>
    url.includes(`/${modelId}/resolve/`) && weights.some((file) => url.endsWith(`/${file}`));
  for (const request of await cache.keys()) if (ours(request.url)) await cache.delete(request);
};
