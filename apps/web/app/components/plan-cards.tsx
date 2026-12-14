import type { ReactNode } from "react";
import { Panel } from "./panel";

/** The plan as the cards show it. Structurally the same as ScriptPlan, so any valid plan fits. */
export interface PlanView {
  readonly title: string;
  readonly hook: string;
  readonly beats: readonly { readonly text: string; readonly seconds: number }[];
  readonly cta: string;
}

/** A script plan as cards: hook, beats with seconds, call to action. Or why there isn't one. */
export function PlanCards(props: {
  readonly plan: PlanView | null;
  /** "1 attempt · 412 tokens" */
  readonly stats?: string;
  readonly error?: string | null;
  readonly actions?: ReactNode;
  readonly badge?: ReactNode;
}) {
  const { plan } = props;
  const total = plan?.beats.reduce((s, b) => s + b.seconds, 0) ?? 0;
  return (
    <Panel
      title="Script plan"
      description="The brief as a typed plan the rest of the app can use, not a block of prose."
      badge={props.badge}
    >
      {props.actions ? (
        <div className="flex flex-wrap items-center gap-2">{props.actions}</div>
      ) : null}
      {props.error ? (
        <p className="text-red-600" data-testid="plan-error">
          {props.error}
        </p>
      ) : null}
      {plan ? (
        <div className="space-y-3" data-testid="plan">
          <h3 className="text-lg font-semibold">{plan.title}</h3>
          <div className="rounded-md border-l-4 border-primary bg-muted p-3">
            <p className="text-xs font-medium text-muted-foreground uppercase">Hook</p>
            <p data-testid="plan-hook">{plan.hook}</p>
          </div>
          <ol className="space-y-2">
            {plan.beats.map((b, i) => (
              <li key={i} className="flex gap-3 rounded-md border p-2" data-testid="plan-beat">
                <span className="w-10 shrink-0 font-mono text-xs text-muted-foreground">
                  {b.seconds}s
                </span>
                <span>{b.text}</span>
              </li>
            ))}
          </ol>
          <div className="rounded-md border p-3">
            <p className="text-xs font-medium text-muted-foreground uppercase">Call to action</p>
            <p data-testid="plan-cta">{plan.cta}</p>
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            {plan.beats.length} beats · {total} s
          </p>
        </div>
      ) : null}
      {props.stats ? (
        <p className="font-mono text-xs text-muted-foreground" data-testid="plan-stats">
          {props.stats}
        </p>
      ) : null}
    </Panel>
  );
}
