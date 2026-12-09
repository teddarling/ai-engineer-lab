import { insertReview, type DbResult, type ReviewRow, type WorkbenchDb } from "@workbench/db";
import { ReviewSchema } from "./schemas.ts";

/**
 * Saves a person's verdict on one traced draft. Expected problems come back as values:
 * a fail without a note is `{ ok: false }`, because a fail with no reason gives you a
 * pass rate and no idea what to fix.
 */
export const saveReview = async (
  db: WorkbenchDb,
  input: unknown,
): Promise<DbResult<{ readonly id: string }>> => {
  const parsed = ReviewSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: { code: "invalid_review", message: parsed.error.message } };
  const review = parsed.data;
  if (review.verdict === "fail" && !review.note.trim()) {
    return {
      ok: false,
      error: { code: "note_required", message: "Add one line on why it failed." },
    };
  }
  const id = crypto.randomUUID();
  await insertReview(db, { id, ...review, note: review.note.trim() });
  return { ok: true, value: { id } };
};

/** Counts per failure type, plus the pass rate. */
export interface Tally {
  readonly reviewed: number;
  readonly passed: number;
  readonly labels: readonly { readonly label: string; readonly count: number }[];
}

/**
 * Tallies reviews: only the newest review of each case counts (you can change your mind),
 * and labels are counted once per case, most common first. Pass `reviews` newest first.
 */
export const tallyReviews = (
  reviews: readonly Pick<ReviewRow, "caseId" | "verdict" | "labels">[],
): Tally => {
  const latest = [...new Map(reviews.toReversed().map((r) => [r.caseId, r])).values()];
  const counts = new Map<string, number>();
  for (const r of latest) {
    for (const label of new Set(r.labels as readonly string[]))
      counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return {
    reviewed: latest.length,
    passed: latest.filter((r) => r.verdict === "pass").length,
    labels: [...counts]
      .map(([label, count]) => ({ label, count }))
      .toSorted((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  };
};
