import { Button } from "@workbench/ui/components/button";
import { useState, type ReactNode } from "react";
import { formatBytes } from "./model-pack-card";
import { Panel } from "./panel";

/** One job as the panel shows it. */
export interface QueueRowView {
  readonly key: string;
  readonly label: string;
  readonly status: string;
  readonly progress: string;
  readonly error?: string;
}

/** Runs one job at a time. Sizes and time come before Start, and a download needs a yes. */
export function QueuePanel(props: {
  readonly rows: readonly QueueRowView[];
  readonly waiting: number;
  readonly running: boolean;
  readonly stopping: boolean;
  readonly blocked: boolean;
  readonly note: string | null;
  readonly timeLeft: string | null;
  readonly downloads: readonly { readonly label: string; readonly bytes: number }[];
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onClear: () => void;
  readonly badge?: ReactNode;
}) {
  // The question is tied to the downloads it listed: change the queue and it asks again.
  const [askedFor, setAskedFor] = useState<string | null>(null);
  const list = props.downloads.map((d) => d.label).join("|");
  const asking = !props.running && list !== "" && askedFor === list;
  const total = props.downloads.reduce((sum, d) => sum + d.bytes, 0);
  return (
    <Panel
      title="Queue"
      description="One at a time: load a model, run all its jobs, then make room for the next."
      badge={props.badge}
    >
      {props.rows.length === 0 ? (
        <p className="text-muted-foreground">Nothing queued. Click cells in the matrix.</p>
      ) : (
        <ol className="space-y-1 font-mono text-xs" data-testid="queue">
          {props.rows.map((r) => (
            <li key={r.key} data-testid="queue-row" data-status={r.status}>
              <span className="inline-block w-20">{r.status}</span>
              {r.label} {r.progress}
              {r.error ? <span className="block text-destructive">{r.error}</span> : null}
            </li>
          ))}
        </ol>
      )}
      {props.timeLeft ? (
        <p className="text-xs text-muted-foreground" data-testid="time-left">
          {props.timeLeft}
        </p>
      ) : null}
      {props.downloads.length && !props.running ? (
        <p className="text-xs" data-testid="queue-downloads">
          Downloads first:{" "}
          {props.downloads.map((d) => `${d.label} (${formatBytes(d.bytes)})`).join(", ")}.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {props.running ? (
          <Button
            variant="outline"
            onClick={props.onStop}
            disabled={props.stopping}
            data-testid="queue-stop"
          >
            {props.stopping ? "Stopping after this step…" : "Stop"}
          </Button>
        ) : asking ? (
          <div
            className="space-y-2 rounded-md border border-amber-400 bg-amber-50 p-3"
            data-testid="queue-confirm"
          >
            <p>
              That downloads {formatBytes(total)}. Check your disk has room. It can take a long
              time.
            </p>
            <div className="flex gap-2">
              <Button
                disabled={props.blocked}
                onClick={() => {
                  setAskedFor(null);
                  props.onStart();
                }}
                data-testid="queue-confirm-yes"
              >
                Download and start
              </Button>
              <Button
                variant="outline"
                onClick={() => setAskedFor(null)}
                data-testid="queue-confirm-no"
              >
                Not now
              </Button>
            </div>
          </div>
        ) : (
          <Button
            disabled={!props.waiting || props.blocked}
            onClick={() => (list ? setAskedFor(list) : props.onStart())}
            data-testid="queue-start"
          >
            Start{props.waiting ? ` (${props.waiting})` : ""}
          </Button>
        )}
        {!props.running && props.rows.length > props.waiting ? (
          <Button variant="ghost" onClick={props.onClear}>
            Clear finished
          </Button>
        ) : null}
      </div>
      {props.running ? (
        <p className="text-xs text-muted-foreground">
          Stay on this page: leaving it stops the queue. A run that didn't finish isn't scored.
        </p>
      ) : null}
      {props.note ? <p className="font-mono text-xs">{props.note}</p> : null}
    </Panel>
  );
}
