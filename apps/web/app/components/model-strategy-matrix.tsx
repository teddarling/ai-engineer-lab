import { Button } from "@workbench/ui/components/button";
import type { ReactNode } from "react";
import { Panel } from "./panel";

/** One cell: a model × strategy, with the settings above the grid. */
export interface MatrixCellView {
  readonly strategy: string;
  readonly state: string | null;
  /** Your last result for exactly this cell, on the briefs in view. */
  readonly last: string | null;
  readonly onToggle: () => void;
}

/** One model in the grid. */
export interface MatrixRowView {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  /** Advice from preflight. It never disables a cell. */
  readonly advice: string | null;
  /** Only when these weights can't run here at all. */
  readonly unavailable: string | null;
  readonly cells: readonly MatrixCellView[];
}

/** Models × strategies. Click a cell to queue it, click again to take it out. */
export function ModelStrategyMatrix(props: {
  readonly strategies: readonly string[];
  readonly rows: readonly MatrixRowView[];
  readonly disabled: boolean;
  readonly controls: ReactNode;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Run matrix"
      description="Every model, every strategy. Click cells to queue them. The queue groups them by model, so each one loads once."
      badge={props.badge}
    >
      {props.controls}
      <div className="overflow-x-auto">
        <table className="w-full text-xs" data-testid="model-matrix">
          <thead className="text-left text-muted-foreground">
            <tr className="border-b">
              <th className="py-1.5 pr-3 font-medium">Model</th>
              {props.strategies.map((s) => (
                <th key={s} className="py-1.5 pr-3 font-medium">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {props.rows.map((row) => (
              <tr key={row.id} className="align-top" data-testid="model-row">
                <td className="max-w-sm py-1.5 pr-3">
                  <strong>{row.label}</strong>
                  <span className="ml-2 font-mono text-muted-foreground">{row.detail}</span>
                  {row.unavailable ? (
                    <p className="text-muted-foreground">{row.unavailable}</p>
                  ) : row.advice ? (
                    <p className="text-amber-700">{row.advice}</p>
                  ) : null}
                </td>
                {row.cells.map((cell) => (
                  <td key={cell.strategy} className="py-1.5 pr-3">
                    <Button
                      size="sm"
                      variant={cell.state === "queued" ? "default" : "outline"}
                      disabled={props.disabled || !!row.unavailable}
                      onClick={cell.onToggle}
                      data-testid="matrix-queue"
                      data-model={row.id}
                      data-strategy={cell.strategy}
                    >
                      {cell.state ?? cell.last ?? "Queue"}
                    </Button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
