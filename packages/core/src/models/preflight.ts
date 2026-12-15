import { err, ok, type Result } from "../result.ts";
import type { Dtype, ModelEntry } from "./registry.ts";

/** Room to spare on top of the download: the cache stores some files twice while writing. */
export const DOWNLOAD_MARGIN = 1.2;

const gb = (bytes: number) => `${(bytes / 1e9).toFixed(2)} GB`;

/**
 * Checks, before anything downloads, that this site has room for a model. Pure: the
 * caller passes in what navigator.storage.estimate() returned, and whether these
 * weights are already in the browser's cache (then they need no more room).
 */
export const canDownload = (
  model: ModelEntry,
  dtype: Dtype,
  storage: { readonly quotaBytes: number; readonly usageBytes: number },
  cached = false,
): Result<{ readonly bytes: number }> => {
  const bytes = model.dtypes[dtype];
  if (bytes === undefined) {
    return err({ code: "no_dtype", message: `${model.label} doesn't ship ${dtype} weights.` });
  }
  if (cached) return ok({ bytes });
  const free = storage.quotaBytes - storage.usageBytes;
  const needed = bytes * DOWNLOAD_MARGIN;
  if (free < needed) {
    return err({
      code: "no_space",
      message: `${model.label} (${dtype}) needs ${gb(bytes)}, plus room to spare: ${gb(needed)} in all. This site can use ${gb(Math.max(free, 0))} more. Free up disk space, and don't use an incognito window (its storage is tiny).`,
    });
  }
  return ok({ bytes });
};
