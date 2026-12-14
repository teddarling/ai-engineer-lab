import type { ReactNode } from "react";
import { Link } from "react-router";
import { Panel } from "./panel";

/** One run, summarized for the matrix. */
export interface MatrixCell {
  readonly runId: string;
  readonly model: string;
  readonly variant: string;
  /** "14/15" for the scorer the matrix is about (schemaValid). */
  readonly passed: string;
  readonly medianTokens: number;
  /** Total tokens ÷ passing cases, or null when nothing passed. */
  readonly tokensPerPass: number | null;
}

/**
 * Runs as a strategy × model grid: what passed, what a case costs, and what a *passing*
 * case costs. Newest run per cell. The controls (model, strategy, run) go in `children`.
 */
export function EvalMatrix(props: {
  readonly cells: readonly MatrixCell[];
  readonly children?: ReactNode;
  readonly badge?: ReactNode;
}) {
  const models = [...new Set(props.cells.map((c) => c.model))];
  const variants = [...new Set(props.cells.map((c) => c.variant))];
  return (
    <Panel
      title="Strategy × model"
      description="Code-scored runs of script-plan-json. Each cell: valid plans, median tokens per case, tokens per valid plan."
      badge={props.badge}
    >
      {props.children}
      {props.cells.length === 0 ? (
        <p className="text-muted-foreground">No scored runs yet.</p>
      ) : (
        <table className="w-full text-xs" data-testid="eval-matrix">
          <thead>
            <tr className="border-b text-left">
              <th className="py-1.5">Strategy</th>
              {models.map((m) => (
                <th key={m}>{m}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => (
              <tr key={v} className="border-b align-top">
                <td className="py-1.5 font-medium">{v}</td>
                {models.map((m) => {
                  const cell = props.cells.find((c) => c.model === m && c.variant === v);
                  return (
                    <td key={m} className="font-mono" data-testid="matrix-cell">
                      {cell ? (
                        <Link
                          to={`/evals/${cell.runId}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {cell.passed} valid · {cell.medianTokens} tok/case ·{" "}
                          {cell.tokensPerPass ?? "—"} tok/valid
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
