import type { ReactNode } from "react";
import { Panel } from "./panel";

/** A draft as it streams: its status, the text so far, and the numbers once it's done. */
export function DraftView(props: {
  readonly status: string;
  readonly text: string;
  /** "12 in · 140 out tokens · first token 80 ms …", once the run has finished. */
  readonly stats?: string;
  readonly error?: string;
  /** Thinking, shown collapsed (lesson 02-03). */
  readonly thinking?: ReactNode;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel title="Draft" description="It streams in as the model writes it." badge={props.badge}>
      <p className="font-mono text-xs text-muted-foreground" data-testid="draft-status">
        {props.status}
      </p>
      {props.thinking}
      <div className="min-h-24 whitespace-pre-wrap" data-testid="draft-text">
        {props.text}
      </div>
      {props.error ? (
        <p className="text-destructive" data-testid="draft-error">
          {props.error}
        </p>
      ) : null}
      {props.stats ? (
        <p className="font-mono text-xs text-muted-foreground" data-testid="draft-stats">
          {props.stats}
        </p>
      ) : null}
    </Panel>
  );
}
