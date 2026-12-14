import { Link } from "react-router";
import type { ReactNode } from "react";
import { Panel } from "./panel";

/** One run's numbers for the summary header. */
export interface SummaryView {
  readonly label: string;
  readonly passRate: string;
  readonly medianMs: number;
  readonly medianInputTokens: number;
  readonly medianOutputTokens: number;
  readonly medianReasoningTokens?: number;
  readonly tokensPerPass: number | null;
  readonly outputTokensPerSec: number;
}

/** One case, both runs. */
export interface CaseRowView {
  readonly caseId: string;
  readonly a: string;
  readonly b: string;
  readonly status: string;
  readonly traceA?: string | null;
  readonly traceB?: string | null;
}

const STATUS_STYLE: Record<string, string> = {
  fixed: "text-green-700",
  broke: "text-red-700",
  flaky: "text-amber-700",
};

/** Two runs: a summary header, then every case with what changed, filterable by status. */
export function CompareView(props: {
  readonly a: SummaryView;
  readonly b: SummaryView;
  readonly cases: readonly CaseRowView[];
  readonly filter: string;
  readonly onFilter: (status: string) => void;
  readonly warning?: string | null;
  readonly badge?: ReactNode;
}) {
  const statuses = ["all", "fixed", "broke", "flaky", "same-pass", "same-fail", "only-a", "only-b"];
  const shown =
    props.filter === "all" ? props.cases : props.cases.filter((c) => c.status === props.filter);
  const row = (s: SummaryView) => (
    <tr className="border-b" key={s.label}>
      <td className="py-1.5 font-medium">{s.label}</td>
      <td>{s.passRate}</td>
      <td>{s.medianMs} ms</td>
      <td>
        {s.medianInputTokens} / {s.medianOutputTokens}
        {s.medianReasoningTokens ? ` (${s.medianReasoningTokens} thinking)` : ""}
      </td>
      <td>{s.tokensPerPass ?? "—"}</td>
      <td>{s.outputTokensPerSec}</td>
    </tr>
  );
  return (
    <Panel
      title="A vs B"
      description="Same dataset, one change. The per-case list shows what the pass rate hides."
      badge={props.badge}
    >
      {props.warning ? (
        <p className="text-amber-700" data-testid="compare-warning">
          {props.warning}
        </p>
      ) : null}
      <table className="w-full font-mono text-xs" data-testid="compare-summary">
        <thead className="text-left font-sans text-muted-foreground">
          <tr>
            <th className="py-1.5">Run</th>
            <th>Pass rate</th>
            <th>Median time</th>
            <th>Median tokens in / out</th>
            <th>Tokens per pass</th>
            <th>Tokens/sec</th>
          </tr>
        </thead>
        <tbody>
          {row(props.a)}
          {row(props.b)}
        </tbody>
      </table>
      <div className="flex flex-wrap gap-1" data-testid="compare-filters">
        {statuses.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => props.onFilter(s)}
            className={`rounded border px-2 py-0.5 text-xs ${props.filter === s ? "bg-muted font-medium" : ""}`}
            data-testid={`filter-${s}`}
          >
            {s} (
            {s === "all" ? props.cases.length : props.cases.filter((c) => c.status === s).length})
          </button>
        ))}
      </div>
      <table className="w-full text-sm" data-testid="compare-cases">
        <thead>
          <tr className="border-b text-left">
            <th className="py-2">Case</th>
            <th>A</th>
            <th>B</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((c) => (
            <tr key={c.caseId} className="border-b" data-testid="compare-row">
              <td className="py-1.5 font-mono">{c.caseId}</td>
              <td>
                {c.traceA ? (
                  <Link to={`/traces/${c.traceA}`} className="underline-offset-4 hover:underline">
                    {c.a}
                  </Link>
                ) : (
                  c.a
                )}
              </td>
              <td>
                {c.traceB ? (
                  <Link to={`/traces/${c.traceB}`} className="underline-offset-4 hover:underline">
                    {c.b}
                  </Link>
                ) : (
                  c.b
                )}
              </td>
              <td className={STATUS_STYLE[c.status] ?? ""} data-testid="compare-status">
                {c.status}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
