/** What the model thought before answering, collapsed. It never goes in the saved draft. */
export function ThinkingPanel(props: {
  readonly thinking: string;
  /** True while the model is still thinking (the answer hasn't started). */
  readonly active: boolean;
  readonly tokens?: number;
}) {
  if (!props.thinking && !props.active) return null;
  return (
    <details className="rounded border bg-muted/40 px-3 py-2 text-xs" data-testid="thinking">
      <summary className="cursor-pointer text-muted-foreground">
        {props.active ? "Thinking…" : "Thought"}
        {props.tokens ? ` (${props.tokens} reasoning tokens)` : ""}
      </summary>
      <p className="mt-2 whitespace-pre-wrap text-muted-foreground" data-testid="thinking-text">
        {props.thinking}
      </p>
    </details>
  );
}
