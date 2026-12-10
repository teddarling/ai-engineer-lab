import { Textarea } from "@workbench/ui/components/textarea";
import type { ReactNode } from "react";
import { Panel } from "./panel";

/** The brief box: the creator's request, a status line under it, and the actions. */
export function BriefForm(props: {
  readonly brief: string;
  readonly onBriefChange: (brief: string) => void;
  /** Shown under the box: the token counter, a budget warning. */
  readonly status?: ReactNode;
  /** Buttons: Draft, Stop, push-to-talk. */
  readonly actions?: ReactNode;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Brief"
      description="What's the video about, who's it for, and how long?"
      badge={props.badge}
    >
      <Textarea
        className="min-h-28"
        value={props.brief}
        onChange={(e) => props.onBriefChange(e.target.value)}
        aria-label="Brief"
        data-testid="brief"
      />
      {props.status}
      {props.actions ? <div className="flex flex-wrap gap-2">{props.actions}</div> : null}
    </Panel>
  );
}
