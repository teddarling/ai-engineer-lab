import { Link } from "react-router";
import type { ReactNode } from "react";
import { Panel } from "./panel";

/** One stored run in the history list. */
export interface HistoryRow {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
}

/** Stored runs, newest first. Pick an A and a B to compare them case by case. */
export function RunHistory(props: {
  readonly rows: readonly HistoryRow[];
  readonly a: string | null;
  readonly b: string | null;
  readonly onPick: (side: "a" | "b", id: string) => void;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Run history"
      description="Pick two runs of the same eval to compare."
      badge={props.badge}
    >
      {props.rows.length === 0 ? (
        <p className="text-muted-foreground">No stored runs yet.</p>
      ) : (
        <table className="w-full text-xs" data-testid="run-history">
          <thead>
            <tr className="border-b text-left">
              <th className="py-1">A</th>
              <th>B</th>
              <th>Run</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r) => (
              <tr key={r.id} className="border-b" data-testid="history-row">
                <td className="py-1">
                  <input
                    type="radio"
                    name="run-a"
                    checked={props.a === r.id}
                    onChange={() => props.onPick("a", r.id)}
                    data-testid="pick-a"
                  />
                </td>
                <td>
                  <input
                    type="radio"
                    name="run-b"
                    checked={props.b === r.id}
                    onChange={() => props.onPick("b", r.id)}
                    data-testid="pick-b"
                  />
                </td>
                <td>
                  <Link to={`/evals/${r.id}`} className="underline-offset-4 hover:underline">
                    {r.label}
                  </Link>
                  <span className="ml-2 text-muted-foreground">{r.detail}</span>
                </td>
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {props.a && props.b ? (
        <Link
          to={`/evals/compare?a=${props.a}&b=${props.b}`}
          className="text-sm underline underline-offset-4"
          data-testid="compare-link"
        >
          Compare A and B →
        </Link>
      ) : null}
    </Panel>
  );
}
