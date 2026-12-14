import { z } from "zod";

export const ModelPriceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  /** The local model this hosted price is a fair comparison for, if any. */
  comparesTo: z.string().optional(),
  /** US dollars per million tokens. */
  inputPerMillion: z.number().nonnegative(),
  outputPerMillion: z.number().nonnegative(),
  /** When the price was copied from `source`. Always shown with the estimate. */
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.string().url(),
  note: z.string().optional(),
});
/** One hosted model's price, copied by hand from its page on a given date. */
export interface ModelPrice extends z.infer<typeof ModelPriceSchema> {}

export const ModelPriceFileSchema = z.object({
  note: z.string(),
  asOf: z.string(),
  prices: z.array(ModelPriceSchema).min(1),
});
/** data/model-prices.json: a dated, hand-edited table. Never fetched at runtime (offline rule). */
export interface ModelPriceFile extends z.infer<typeof ModelPriceFileSchema> {}
