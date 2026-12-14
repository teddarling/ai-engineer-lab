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

/** A cost estimate, always with the date its price was copied. */
export interface CostEstimate {
  readonly usd: number;
  readonly asOf: string;
}

/**
 * What these tokens would cost on a hosted model: input and output tokens times its
 * per-million prices. Reasoning tokens are output tokens, and they're billed as output.
 * An estimate from a dated table, not a quote: show `asOf` next to it.
 */
export const estimateCost = (
  usage: { readonly inputTokens: number; readonly outputTokens: number },
  price: Pick<ModelPrice, "inputPerMillion" | "outputPerMillion" | "asOf">,
): CostEstimate => ({
  usd:
    (usage.inputTokens * price.inputPerMillion + usage.outputTokens * price.outputPerMillion) /
    1_000_000,
  asOf: price.asOf,
});
