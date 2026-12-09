import { Button } from "@workbench/ui/components/button";
import { Progress } from "@workbench/ui/components/progress";
import type { ReactNode } from "react";
import { Panel } from "./panel";

/** Runs a dataset: an estimate first, a progress count while it runs, and cancel. */
export function EvalRunPanel(props: {
  readonly dataset: string;
  readonly cases: number;
  /** Cases that have no draft yet, for "Run the rest". */
  readonly missing: number;
  readonly estimate?: string;
  readonly progress: { readonly done: number; readonly total: number } | null;
  readonly summary?: ReactNode;
  readonly onRun: (onlyMissing: boolean) => void;
  readonly onCancel: () => void;
  readonly badge?: ReactNode;
}) {
  const running = props.progress !== null;
  return (
    <Panel
      title={`Run ${props.dataset}`}
      description={`${props.cases} briefs, the same every time. One trace per brief.`}
      badge={props.badge}
    >
      {props.estimate ? (
        <p className="text-muted-foreground" data-testid="run-estimate">
          {props.estimate}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => props.onRun(false)} disabled={running} data-testid="run-dataset">
          Run dataset
        </Button>
        <Button
          variant="outline"
          onClick={() => props.onRun(true)}
          disabled={running || props.missing === 0}
          data-testid="run-missing"
        >
          Run the rest ({props.missing})
        </Button>
        <Button
          variant="outline"
          onClick={props.onCancel}
          disabled={!running}
          data-testid="cancel-run"
        >
          Cancel
        </Button>
      </div>
      {props.progress ? (
        <div className="space-y-1">
          <Progress value={(props.progress.done / Math.max(props.progress.total, 1)) * 100} />
          <p className="font-mono text-xs" data-testid="run-progress">
            {props.progress.done} / {props.progress.total}
          </p>
        </div>
      ) : null}
      {props.summary}
    </Panel>
  );
}
