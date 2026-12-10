import { Button } from "@workbench/ui/components/button";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Panel } from "./panel";

/** One trace as the list shows it: totals for the whole tree of spans. */
export interface TraceSummary {
  readonly id: string;
  readonly name: string;
  readonly startedAt: Date;
  readonly durationMs: number | null;
  readonly status: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly totalTokens: number;
}

const time = (d: Date) => d.toLocaleString(undefined, { dateStyle: "short", timeStyle: "medium" });

/** Every trace, newest first, with its total tokens and duration. */
export function TraceList(props: {
  readonly traces: readonly TraceSummary[];
  readonly onClear: (olderThanDays: number) => Promise<void>;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Traces"
      description="One row per action. Open one to see its spans."
      badge={props.badge}
    >
      {props.traces.length === 0 ? (
        <p className="text-muted-foreground" data-testid="traces-empty">
          No traces yet. Generate something on /setup.
        </p>
      ) : (
        <table className="w-full text-xs" data-testid="trace-list">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-1.5 pr-3 font-medium">Trace</th>
              <th className="py-1.5 pr-3 font-medium">Started</th>
              <th className="py-1.5 pr-3 text-right font-medium">Duration</th>
              <th className="py-1.5 pr-3 text-right font-medium">In</th>
              <th className="py-1.5 pr-3 text-right font-medium">Out</th>
              <th className="py-1.5 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y font-mono">
            {props.traces.map((t) => (
              <tr key={t.id} data-testid="trace-row">
                <td className="py-1.5 pr-3 font-sans">
                  <Link className="underline underline-offset-4" to={`/traces/${t.id}`}>
                    {t.name}
                  </Link>
                  {t.status === "error" ? (
                    <span className="ml-2 text-destructive">error</span>
                  ) : null}
                </td>
                <td className="py-1.5 pr-3">{time(t.startedAt)}</td>
                <td className="py-1.5 pr-3 text-right">
                  {t.durationMs === null ? "—" : `${Math.round(t.durationMs)} ms`}
                </td>
                <td className="py-1.5 pr-3 text-right">{t.inputTokens}</td>
                <td className="py-1.5 pr-3 text-right">{t.outputTokens}</td>
                <td className="py-1.5 text-right">{t.totalTokens}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Button variant="outline" size="sm" onClick={() => props.onClear(7)}>
        Clear traces older than 7 days
      </Button>
    </Panel>
  );
}
