import type { ReactNode } from "react";
import { Panel } from "./panel";

/** One model's run: how many outputs fell in each failure type ("ok" included). */
export interface ParseRateRow {
  readonly model: string;
  readonly total: number;
  readonly counts: Readonly<Record<string, number>>;
}

/** Parse rate per model as bars, with the failure types underneath. Plain divs, no chart library. */
export function ParseRateChart(props: {
  readonly rows: readonly ParseRateRow[];
  readonly running?: string | null;
  /** Click a row to see its failing cases. */
  readonly onSelect?: (model: string) => void;
  readonly selected?: string | null;
  readonly children?: ReactNode;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Parse rate by model"
      description="The golden set with JSON prompt v1, at temperature 0: reruns come out close, but not always identical."
      badge={props.badge}
    >
      {props.children}
      {props.running ? <p className="font-mono text-xs">{props.running}</p> : null}
      <ul className="space-y-3" data-testid="parse-rates">
        {props.rows.map((row) => {
          const ok = row.counts.ok ?? 0;
          const pct = row.total ? Math.round((ok / row.total) * 100) : 0;
          const failures = Object.entries(row.counts).filter(([k, n]) => k !== "ok" && n > 0);
          return (
            <li
              key={row.model}
              className={`space-y-1 rounded-md p-1 ${props.onSelect ? "cursor-pointer hover:bg-muted/50" : ""} ${props.selected === row.model ? "bg-muted" : ""}`}
              data-testid="parse-rate-row"
              onClick={() => props.onSelect?.(row.model)}
            >
              <div className="flex justify-between font-mono text-xs">
                <span>{row.model}</span>
                <span data-testid="parse-rate">
                  {ok}/{row.total} parsed ({pct}%)
                </span>
              </div>
              <div className="h-3 rounded bg-muted">
                <div className="h-3 rounded bg-primary" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">
                {failures.map(([k, n]) => `${k} ${n}`).join(" · ") || "no failures"}
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
