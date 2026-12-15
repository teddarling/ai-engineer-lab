import type { ReactNode } from "react";
import { Panel } from "./panel";

/** One dot: a leaderboard row. */
export interface Dot {
  readonly id: string;
  /** The row's number in the table. */
  readonly n: number;
  readonly label: string;
  readonly seconds: number;
  readonly passRate: number;
  readonly reference: boolean;
}

const W = 720;
const H = 320;
const PAD = { left: 52, right: 20, top: 44, bottom: 40 };
const TICKS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];

/** Quality against speed, as plain SVG. Time is on a log axis: the runs span 1 s to minutes. */
export function QualitySpeedChart(props: {
  readonly dots: readonly Dot[];
  readonly badge?: ReactNode;
}) {
  const times = props.dots.map((d) => Math.max(d.seconds, 0.01));
  const low = Math.log10(Math.min(1, ...times) / 1.3);
  const high = Math.log10(Math.max(2, ...times) * 1.3);
  const x = (seconds: number) =>
    PAD.left +
    ((Math.log10(Math.max(seconds, 0.01)) - low) / (high - low)) * (W - PAD.left - PAD.right);
  const y = (rate: number) => H - PAD.bottom - rate * (H - PAD.top - PAD.bottom);

  // Dots often share a spot (many runs pass everything): stack their numbers upward.
  const placed: { x: number; y: number }[] = [];
  const marks = props.dots
    .toSorted((a, b) => a.seconds - b.seconds)
    .map((dot) => {
      const at = { x: x(dot.seconds), y: y(dot.passRate) };
      const lane = placed.filter(
        (p) => Math.abs(p.x - at.x) < 16 && Math.abs(p.y - at.y) < 10,
      ).length;
      placed.push(at);
      return { dot, ...at, labelY: at.y - 7 - lane * 11 };
    });
  return (
    <Panel
      title="Quality vs speed"
      description="Up is better, left is faster. Each number is a row in the leaderboard."
      badge={props.badge}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mx-auto w-full max-w-3xl"
        role="img"
        aria-label="Pass rate against median seconds per case"
        data-testid="quality-speed"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((rate) => (
          <g key={rate}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(rate)}
              y2={y(rate)}
              className="stroke-muted"
            />
            <text
              x={PAD.left - 8}
              y={y(rate) + 4}
              textAnchor="end"
              className="fill-muted-foreground text-[11px]"
            >
              {rate * 100}%
            </text>
          </g>
        ))}
        {TICKS.filter((t) => Math.log10(t) >= low && Math.log10(t) <= high).map((t) => (
          <text
            key={t}
            x={x(t)}
            y={H - PAD.bottom + 16}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            {t} s
          </text>
        ))}
        <text
          x={(W + PAD.left) / 2}
          y={H - 6}
          textAnchor="middle"
          className="fill-muted-foreground text-[11px]"
        >
          median seconds per case (log scale)
        </text>
        {marks.map(({ dot, x: cx, y: cy, labelY }) => (
          <g key={dot.id}>
            <title>{`${dot.n}. ${dot.label}: ${Math.round(dot.passRate * 100)}%, ${dot.seconds.toFixed(1)} s`}</title>
            <circle
              cx={cx}
              cy={cy}
              r={4.5}
              className={dot.reference ? "fill-muted-foreground/60" : "fill-primary"}
              data-testid="chart-dot"
            />
            <text
              x={cx}
              y={labelY}
              textAnchor="middle"
              className="fill-foreground font-mono text-[10px]"
            >
              {dot.n}
            </text>
          </g>
        ))}
      </svg>
    </Panel>
  );
}
