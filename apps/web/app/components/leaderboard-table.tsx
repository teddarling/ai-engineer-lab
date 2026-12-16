import { sortRows } from "@workbench/evals";
import { Button } from "@workbench/ui/components/button";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatBytes } from "./model-pack-card";
import { Panel } from "./panel";

/** One row as the table shows it. Numbers stay numbers, so they sort. */
export interface LeaderboardRowView {
  readonly id: string;
  readonly label: string;
  readonly where: string;
  readonly reference: boolean;
  readonly otherDataset: boolean;
  readonly runs: string;
  readonly passRate: number;
  readonly flaky: number | null;
  readonly seconds: number;
  readonly ttftMs: number | null;
  readonly tokensPerSec: number;
  readonly input: number;
  readonly output: number;
  readonly reasoning: number;
  readonly tokensPerPass: number | null;
  readonly coldLoadMs: number | null;
  readonly warmLoadMs: number | null;
  readonly bytes: number | null;
  readonly localCost: number | null;
  readonly cost: number | null;
}

interface Column {
  readonly id: string;
  readonly label: string;
  readonly value: (r: LeaderboardRowView) => number | null;
  readonly show: (value: number) => string;
  /** Which way is better, so the first click puts the best on top. */
  readonly best: "asc" | "desc";
}

const whole = (v: number) => String(Math.round(v));
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const COLUMNS: readonly Column[] = [
  {
    id: "pass",
    label: "Pass",
    value: (r) => r.passRate,
    show: (v) => `${Math.round(v * 100)}%`,
    best: "desc",
  },
  { id: "flaky", label: "Flaky", value: (r) => r.flaky, show: whole, best: "asc" },
  {
    id: "seconds",
    label: "s/case",
    value: (r) => r.seconds,
    show: (v) => v.toFixed(1),
    best: "asc",
  },
  { id: "ttft", label: "TTFT ms", value: (r) => r.ttftMs, show: whole, best: "asc" },
  { id: "speed", label: "Tok/s", value: (r) => r.tokensPerSec, show: whole, best: "desc" },
  { id: "input", label: "In", value: (r) => r.input, show: whole, best: "asc" },
  { id: "output", label: "Out", value: (r) => r.output, show: whole, best: "asc" },
  { id: "reasoning", label: "Thinking", value: (r) => r.reasoning, show: whole, best: "asc" },
  { id: "perPass", label: "Tokens/pass", value: (r) => r.tokensPerPass, show: whole, best: "asc" },
  { id: "cold", label: "Cold load", value: (r) => r.coldLoadMs, show: secs, best: "asc" },
  { id: "warm", label: "Warm load", value: (r) => r.warmLoadMs, show: secs, best: "asc" },
  { id: "size", label: "Weights", value: (r) => r.bytes, show: formatBytes, best: "asc" },
  {
    id: "local",
    label: "Local cost",
    value: (r) => r.localCost,
    show: (v) => v.toFixed(1),
    best: "asc",
  },
];
const COST: Column = {
  id: "cost",
  label: "Hosted $/1,000",
  value: (r) => r.cost,
  show: (v) => `$${v.toFixed(2)}`,
  best: "asc",
};

export interface BoardSort {
  readonly id: string;
  readonly direction: "asc" | "desc";
}
export const DEFAULT_SORT: BoardSort = { id: "pass", direction: "desc" };

/** The rows in display order. The chart uses it too, so a dot's number is its row's number. */
export const inOrder = (
  rows: readonly LeaderboardRowView[],
  sort: BoardSort,
): readonly LeaderboardRowView[] => {
  const column = [...COLUMNS, COST].find((c) => c.id === sort.id);
  const bySpeed = sortRows(rows, (r) => r.seconds, "asc"); // ties go to the faster row
  return column ? sortRows(bySpeed, column.value, sort.direction) : bySpeed;
};

/** The leaderboard: already sorted, with two picks to compare case by case. */
export function LeaderboardTable(props: {
  readonly rows: readonly LeaderboardRowView[];
  readonly sort: BoardSort;
  readonly onSort: (sort: BoardSort) => void;
  /** The price date, when the cost column is on. */
  readonly costAsOf: string | null;
  readonly pair: { readonly a: string | null; readonly b: string | null };
  readonly onPick: (side: "a" | "b", id: string) => void;
  readonly compareTo: string | null;
  readonly controls: ReactNode;
  readonly badge?: ReactNode;
}) {
  const columns = props.costAsOf ? [...COLUMNS, COST] : COLUMNS;
  return (
    <Panel
      title="Leaderboard"
      description="Every row is scored on the same briefs. Grey rows were recorded on another machine."
      badge={props.badge}
    >
      {props.controls}
      <div className="overflow-x-auto">
        <table className="w-full text-xs" data-testid="leaderboard">
          <thead className="text-left text-muted-foreground">
            <tr className="border-b align-bottom">
              <th className="pr-1 font-medium">A</th>
              <th className="pr-2 font-medium">B</th>
              <th className="pr-2 font-medium">#</th>
              <th className="sticky left-0 z-10 bg-card pr-3 font-medium">Run</th>
              <th className="pr-3 font-medium">Briefs × repeats</th>
              {columns.map((c) => {
                const active = props.sort.id === c.id;
                const flipped = props.sort.direction === "asc" ? "desc" : "asc";
                return (
                  <th
                    key={c.id}
                    className="pr-2 text-right font-medium"
                    aria-sort={
                      active
                        ? props.sort.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-auto px-1 py-1 text-xs whitespace-normal"
                      onClick={() =>
                        props.onSort({ id: c.id, direction: active ? flipped : c.best })
                      }
                      data-testid={`sort-${c.id}`}
                    >
                      {c.label}
                      {c.id === COST.id ? ` (as of ${props.costAsOf})` : ""}
                      {active ? (props.sort.direction === "asc" ? " ↑" : " ↓") : ""}
                    </Button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y">
            {props.rows.map((r, i) => (
              <tr
                key={r.id}
                className={r.reference ? "text-muted-foreground" : ""}
                data-testid="board-row"
                data-source={r.reference ? "reference" : "local"}
              >
                {(["a", "b"] as const).map((side) => (
                  <td key={side} className="py-1.5 pr-1">
                    <input
                      type="radio"
                      name={`board-${side}`}
                      aria-label={`${side.toUpperCase()}: row ${i + 1}`}
                      checked={props.pair[side] === r.id}
                      onChange={() => props.onPick(side, r.id)}
                      data-testid={`board-${side}`}
                    />
                  </td>
                ))}
                <td className="pr-2 font-mono">{i + 1}</td>
                <td className="sticky left-0 z-10 min-w-48 bg-card py-1.5 pr-3">
                  <Link to={`/evals/${r.id}`} className="underline-offset-4 hover:underline">
                    {r.label}
                  </Link>
                  <span className="block font-mono text-[11px] text-muted-foreground">
                    {r.where}
                    {r.otherDataset ? (
                      <strong className="ml-2 text-amber-700">
                        another dataset: don't compare
                      </strong>
                    ) : null}
                  </span>
                </td>
                <td className="pr-3 font-mono whitespace-nowrap">{r.runs}</td>
                {columns.map((c) => {
                  const value = c.value(r);
                  return (
                    <td
                      key={c.id}
                      className="pr-2 text-right font-mono whitespace-nowrap"
                      data-col={c.id}
                    >
                      {value === null ? "—" : c.show(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {props.rows.length === 0 ? (
        <p className="text-muted-foreground">No finished runs on these briefs yet.</p>
      ) : null}
      {props.compareTo ? (
        <Link
          to={props.compareTo}
          className="underline underline-offset-4"
          data-testid="board-compare"
        >
          Compare A and B, case by case →
        </Link>
      ) : null}
    </Panel>
  );
}
