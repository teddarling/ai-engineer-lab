interface Point {
  readonly x: number;
  readonly y: number;
}

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const RADIUS = 4.5;
/** Where a number may go around its dot, best first: above, below, beside, then further out. */
const OFFSETS: readonly Point[] = [
  { x: 0, y: -7 },
  { x: 0, y: 15 },
  { x: -13, y: 3.5 },
  { x: 13, y: 3.5 },
  { x: -11, y: -7 },
  { x: 11, y: -7 },
  { x: -11, y: 14 },
  { x: 11, y: 14 },
  { x: 0, y: -18 },
  { x: 0, y: 26 },
  { x: 0, y: -29 },
  { x: 0, y: -40 },
];

/** A centered 10 px monospace number from its baseline, with room so 8 and 9 don't read as 89. */
export const labelBox = (at: Point, text: string): Box => ({
  left: at.x - text.length * 3 - 1.5,
  right: at.x + text.length * 3 + 1.5,
  top: at.y - 8,
  bottom: at.y,
});

export const dotBox = (at: Point): Box => ({
  left: at.x - RADIUS,
  right: at.x + RADIUS,
  top: at.y - RADIUS,
  bottom: at.y + RADIUS,
});

export const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * A place for each dot's number that covers neither another number nor a dot. Many runs
 * score the same, so dots crowd. A number with no free place stays above its dot. Pure.
 */
export const placeLabels = (
  dots: readonly (Point & { readonly text: string })[],
  /** The plot's bottom edge: the axis labels are below it. */
  floor: number,
): readonly Point[] => {
  const taken = dots.map(dotBox);
  return dots.map(({ x, y, text }) => {
    const options = OFFSETS.map((o) => ({ x: x + o.x, y: y + o.y }));
    const at =
      options.find((option) => {
        const box = labelBox(option, text);
        return box.top >= 0 && box.bottom <= floor + 4 && !taken.some((t) => overlaps(box, t));
      }) ?? options[0]!;
    taken.push(labelBox(at, text));
    return at;
  });
};
