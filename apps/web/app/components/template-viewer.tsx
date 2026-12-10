import type { ChatMessage } from "@workbench/core/engine";
import type { ReactNode } from "react";
import { Panel } from "./panel";

/** A rendered prompt as the viewer shows it, or why it couldn't be rendered. */
export type TemplateView =
  | {
      readonly ok: true;
      readonly value: {
        readonly text: string;
        readonly inputTokens: number;
        readonly contentTokens: number;
      };
    }
  | { readonly ok: false; readonly error: { readonly message: string } };

/** "your text" vs "template + system" as two bars, so the hidden tokens are visible. */
export function TokenBars(props: {
  readonly briefTokens: number;
  readonly totalTokens: number;
  readonly contextLength?: number;
}) {
  const hidden = Math.max(props.totalTokens - props.briefTokens, 0);
  const pct = (n: number) => `${props.totalTokens ? (n / props.totalTokens) * 100 : 0}%`;
  return (
    <div className="space-y-1" data-testid="token-bars">
      <div className="flex h-3 overflow-hidden rounded bg-muted">
        <span className="bg-primary" style={{ width: pct(props.briefTokens) }} />
        <span className="bg-primary/40" style={{ width: pct(hidden) }} />
      </div>
      <p className="font-mono text-xs text-muted-foreground" data-testid="token-counts">
        your text {props.briefTokens} · template + system {hidden} · total {props.totalTokens}
        {props.contextLength ? ` of ${props.contextLength}` : ""} tokens
      </p>
    </div>
  );
}

/** The messages array next to the exact text the model reads, for one model's template. */
export function TemplateViewer(props: {
  readonly title: string;
  readonly messages: readonly ChatMessage[];
  readonly view: TemplateView | null;
  /** Tokens in the user's own text, for the bars. */
  readonly briefTokens?: number;
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title={props.title}
      description="On the left, what the app sends. On the right, what the model reads."
      badge={props.badge}
    >
      <div className="grid gap-3 md:grid-cols-2">
        <pre
          className="max-h-96 overflow-auto rounded bg-muted p-2 text-xs whitespace-pre-wrap"
          data-testid="template-messages"
        >
          {JSON.stringify(props.messages, null, 2)}
        </pre>
        <pre
          className="max-h-96 overflow-auto rounded bg-muted p-2 text-xs whitespace-pre-wrap"
          data-testid="template-text"
        >
          {props.view === null
            ? "…"
            : props.view.ok
              ? props.view.value.text
              : props.view.error.message}
        </pre>
      </div>
      {props.view?.ok ? (
        <TokenBars
          briefTokens={props.briefTokens ?? props.view.value.contentTokens}
          totalTokens={props.view.value.inputTokens}
        />
      ) : null}
    </Panel>
  );
}
