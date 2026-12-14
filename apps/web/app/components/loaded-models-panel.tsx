import { Button } from "@workbench/ui/components/button";
import type { ReactNode } from "react";
import { formatBytes } from "./model-pack-card";
import { Panel } from "./panel";

/** One model the worker still holds, with its download size as a stand-in for its memory. */
export interface LoadedRow {
  readonly label: string;
  readonly weights: string;
  readonly bytes: number;
}

/**
 * What the worker keeps in GPU memory right now. Two leak-free switches leave one row;
 * switching without dispose leaves one row per model, until the device runs out.
 */
export function LoadedModelsPanel(props: {
  readonly rows: readonly LoadedRow[];
  readonly onLeak: () => void;
  readonly onSwitch: () => void;
  readonly onRefresh: () => void;
  readonly busy?: string | null;
  readonly badge?: ReactNode;
}) {
  const total = props.rows.reduce((sum, r) => sum + r.bytes, 0);
  return (
    <Panel
      title="Models in the worker"
      description="Each loaded model holds its weights in GPU memory until it's disposed."
      badge={props.badge}
    >
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={props.onLeak}
          disabled={!!props.busy}
          data-testid="load-leaky"
        >
          Load the next model (no dispose)
        </Button>
        <Button onClick={props.onSwitch} disabled={!!props.busy} data-testid="switch-model">
          Switch to the next model
        </Button>
        <Button
          variant="ghost"
          onClick={props.onRefresh}
          disabled={!!props.busy}
          data-testid="refresh-loaded"
        >
          Refresh
        </Button>
      </div>
      {props.busy ? <p className="font-mono text-xs">{props.busy}</p> : null}
      <p className="font-mono text-sm" data-testid="loaded-count">
        {props.rows.length} model{props.rows.length === 1 ? "" : "s"} loaded · about{" "}
        {formatBytes(total)} of weights
      </p>
      <ul className="space-y-1 font-mono text-xs" data-testid="loaded-models">
        {props.rows.map((r, i) => (
          <li key={`${r.label}-${i}`}>
            {r.label} · {r.weights}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
