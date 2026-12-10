import { Button } from "@workbench/ui/components/button";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Panel } from "./panel";

/** A finished bench: the median speed, each run, and the trace that holds them. */
export type BenchOutcome =
  | {
      readonly ok: true;
      readonly value: {
        readonly medianTokensPerSec: number;
        readonly runs: readonly { readonly ttftMs: number; readonly outputTokensPerSec: number }[];
        readonly traceId: string;
      };
    }
  | { readonly ok: false; readonly error: { readonly message: string } };

/** Runs the bench: a fixed prompt, 64 tokens, 3 runs, median tokens/sec. */
export function BenchPanel(props: {
  readonly label: string;
  readonly run: () => Promise<BenchOutcome>;
  readonly badge?: ReactNode;
}) {
  const [outcome, setOutcome] = useState<BenchOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    setOutcome(await props.run());
    setBusy(false);
  };

  return (
    <Panel
      title="Measure this device"
      description={`${props.label}: a fixed prompt, 64 tokens, 3 runs. The median turns the estimate into a measurement.`}
      badge={props.badge}
    >
      <Button onClick={start} disabled={busy} data-testid="bench">
        {busy ? "Running…" : "Run the bench"}
      </Button>
      {outcome?.ok ? (
        <div className="space-y-1 font-mono text-xs">
          <p className="text-sm" data-testid="bench-median">
            Median {outcome.value.medianTokensPerSec.toFixed(1)} tokens/sec
          </p>
          {outcome.value.runs.map((r, i) => (
            <p key={i} className="text-muted-foreground">
              Run {i + 1}: first token {Math.round(r.ttftMs)} ms · {r.outputTokensPerSec.toFixed(1)}{" "}
              tokens/sec
            </p>
          ))}
          <Link
            className="font-sans underline underline-offset-4"
            to={`/traces/${outcome.value.traceId}`}
          >
            Open the trace
          </Link>
        </div>
      ) : outcome ? (
        <p className="text-destructive">{outcome.error.message}</p>
      ) : null}
    </Panel>
  );
}
