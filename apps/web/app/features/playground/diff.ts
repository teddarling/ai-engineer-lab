/** One word of a diff: in both runs, only in the first, or only in the second. */
export interface DiffPart {
  readonly word: string;
  readonly kind: "same" | "removed" | "added";
}

/**
 * Stretch: a word diff of two drafts, with a longest-common-subsequence table.
 * Fine for drafts of a few hundred words; quadratic in the word count.
 */
export const diffWords = (a: string, b: string): readonly DiffPart[] => {
  const x = a.split(/\s+/).filter(Boolean);
  const y = b.split(/\s+/).filter(Boolean);
  const lcs = Array.from({ length: x.length + 1 }, () =>
    Array.from({ length: y.length + 1 }, () => 0),
  );
  for (let i = x.length - 1; i >= 0; i--) {
    for (let j = y.length - 1; j >= 0; j--) {
      const row = lcs[i] as number[];
      row[j] =
        x[i] === y[j]
          ? (lcs[i + 1]?.[j + 1] ?? 0) + 1
          : Math.max(lcs[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  const out: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      out.push({ word: x[i] as string, kind: "same" });
      i++;
      j++;
    } else if ((lcs[i + 1]?.[j] ?? 0) >= (lcs[i]?.[j + 1] ?? 0)) {
      out.push({ word: x[i++] as string, kind: "removed" });
    } else {
      out.push({ word: y[j++] as string, kind: "added" });
    }
  }
  for (; i < x.length; i++) out.push({ word: x[i] as string, kind: "removed" });
  for (; j < y.length; j++) out.push({ word: y[j] as string, kind: "added" });
  return out;
};
