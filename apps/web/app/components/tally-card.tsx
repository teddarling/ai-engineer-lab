import type { ReactNode } from "react";
import { Panel } from "./panel";

/** The failure types from your notes, counted: the first number in the course's before-and-after story. */
export function TallyCard(props: {
  readonly reviewed: number;
  readonly total: number;
  readonly passed: number;
  readonly labels: readonly { readonly label: string; readonly count: number }[];
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Failure types"
      description="Named from your notes. Later modules fix them one by one."
      badge={props.badge}
    >
      <p className="font-mono" data-testid="pass-rate">
        {props.passed} of {props.reviewed} reviewed passed ({props.total} in the dataset)
      </p>
      <ul className="space-y-1" data-testid="tally">
        {props.labels.map((l) => (
          <li key={l.label}>
            <strong>
              {l.count} of {props.reviewed}
            </strong>{" "}
            {l.label}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
