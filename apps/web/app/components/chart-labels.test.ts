import { describe, expect, it } from "vitest";
import { dotBox, labelBox, overlaps, placeLabels } from "./chart-labels.ts";

const FLOOR = 280;
const at = (text: string, x: number, y: number) => ({ text, x, y });

/** Every pair of things drawn on top of each other. */
const clashes = (dots: readonly ReturnType<typeof at>[]) => {
  const labels = placeLabels(dots, FLOOR).map((p, i) => ({
    name: dots[i]!.text,
    box: labelBox(p, dots[i]!.text),
  }));
  return labels.flatMap((a, i) => [
    ...labels.slice(i + 1).flatMap((b) => (overlaps(a.box, b.box) ? [`${a.name}/${b.name}`] : [])),
    ...dots.flatMap((d) => (overlaps(a.box, dotBox(d)) ? [`${a.name} on dot ${d.text}`] : [])),
  ]);
};

describe("placeLabels", () => {
  it("separates the crowds in the M4 Max reference runs", () => {
    const dots = [
      at("8", 131, 60),
      at("1", 136, 44),
      at("9", 139, 60),
      at("2", 279, 44),
      at("3", 284, 44),
      at("13", 698, 91),
      at("14", 702, 104),
    ];
    expect(clashes(dots)).toEqual([]);
  });

  it("keeps runs that score 0 off the axis labels", () => {
    const dots = [at("17", 300, FLOOR), at("18", 305, FLOOR)];
    expect(clashes(dots)).toEqual([]);
    for (const p of placeLabels(dots, FLOOR)) expect(p.y).toBeLessThanOrEqual(FLOOR + 4);
  });

  it("puts a lone number above its dot", () => {
    expect(placeLabels([at("1", 100, 100)], FLOOR)).toEqual([{ x: 100, y: 93 }]);
  });
});
