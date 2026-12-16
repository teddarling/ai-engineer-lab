import type { ModelFit } from "./picker.ts";

/** The part of a leaderboard row the default is chosen from. */
export interface MeasuredRow {
  readonly model: string;
  readonly device: string;
  readonly dtype: string;
  readonly passRate: number;
  readonly medianMs: number;
}

/** Five points. On 15 briefs one brief is 6.7 points, so there it means a tie. */
export const WITHIN_OF_TOP = 0.05;

/**
 * Moves the picker's default to what the evals found: of the models that fit well, the
 * fastest within five points of the best pass rate. Opt-in models are never the default.
 * Pass only runs from this device, scored on the same briefs. With none, nothing moves. Pure.
 */
export const withMeasuredDefault = (
  fits: readonly ModelFit[],
  rows: readonly MeasuredRow[],
  device: string,
): readonly ModelFit[] => {
  const able = fits.filter((f) => f.fit === "good" && !f.model.optIn);
  // A run counts only for the weights the picker would load on this device.
  const measured = rows.filter(
    (r) => r.device === device && able.some((f) => f.model.id === r.model && f.dtype === r.dtype),
  );
  if (!measured.length) return fits;
  const top = Math.max(...measured.map((r) => r.passRate));
  // The epsilon keeps 0.95 within five points of 1 despite floating point.
  const [winner] = measured
    .filter((r) => top - r.passRate <= WITHIN_OF_TOP + 1e-9)
    .toSorted((a, b) => a.medianMs - b.medianMs);
  if (!winner) return fits;
  const why = `The default from your evals: ${Math.round(winner.passRate * 100)}% of the briefs passed every scorer, and it's the fastest within 5 points of your best good fit.`;
  return fits.map((f) => {
    const isDefault = f.model.id === winner.model;
    return { ...f, isDefault, reasons: isDefault ? [why, ...f.reasons] : f.reasons };
  });
};
