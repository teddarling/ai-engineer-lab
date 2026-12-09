import { Button } from "@workbench/ui/components/button";
import { useState } from "react";

/** A span as stored: what the tree needs to draw it. */
export interface SpanView {
  readonly id: string;
  readonly parentId: string | null;
  readonly name: string;
  readonly kind: string;
  readonly startMs: number;
  readonly endMs: number | null;
  readonly status: string;
  readonly attrs: unknown;
  readonly input: unknown;
  readonly output: unknown;
  readonly error: unknown;
}

/** Spans in tree order (parents before children), each with its depth. */
const flatten = (spans: readonly SpanView[]): readonly { span: SpanView; depth: number }[] => {
  const ids = new Set(spans.map((s) => s.id));
  const walk = (parentId: string | null, depth: number): { span: SpanView; depth: number }[] =>
    spans
      .filter((s) =>
        parentId === null ? !s.parentId || !ids.has(s.parentId) : s.parentId === parentId,
      )
      .toSorted((a, b) => a.startMs - b.startMs)
      .flatMap((span) => [{ span, depth }, ...walk(span.id, depth + 1)]);
  return walk(null, 0);
};

const json = (value: unknown) => JSON.stringify(value, null, 2);

/** The span tree: a timing bar per span, and its attributes, input, and output on click. */
export function SpanTree(props: {
  readonly spans: readonly SpanView[];
  readonly copyJson: string;
}) {
  const rows = flatten(props.spans);
  const [selected, setSelected] = useState(rows[0]?.span.id);
  const [copied, setCopied] = useState(false);
  const start = Math.min(...props.spans.map((s) => s.startMs));
  const end = Math.max(...props.spans.map((s) => s.endMs ?? s.startMs));
  const width = Math.max(end - start, 1);
  const current = props.spans.find((s) => s.id === selected);

  const copy = async () => {
    await navigator.clipboard.writeText(props.copyJson);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1" data-testid="span-tree">
        {rows.map(({ span, depth }) => {
          const duration = (span.endMs ?? span.startMs) - span.startMs;
          return (
            <button
              key={span.id}
              type="button"
              onClick={() => setSelected(span.id)}
              data-testid="span-row"
              className={`grid w-full grid-cols-[14rem_1fr_5rem] items-center gap-3 rounded px-2 py-1 text-left text-xs ${span.id === selected ? "bg-muted" : "hover:bg-muted/50"}`}
            >
              <span style={{ paddingLeft: `${depth}rem` }} className="truncate">
                {span.name} <span className="text-muted-foreground">{span.kind}</span>
              </span>
              <span className="relative h-2 rounded bg-muted">
                <span
                  className={`absolute h-2 rounded ${span.status === "error" ? "bg-destructive" : "bg-primary"}`}
                  style={{
                    left: `${((span.startMs - start) / width) * 100}%`,
                    width: `${Math.max((duration / width) * 100, 0.5)}%`,
                  }}
                />
              </span>
              <span className="text-right font-mono">{Math.round(duration)} ms</span>
            </button>
          );
        })}
      </div>
      {current ? (
        <div className="grid gap-3 md:grid-cols-3" data-testid="span-detail">
          {(
            [
              ["Attributes", current.attrs],
              ["Input", current.input],
              ["Output", current.error ?? current.output],
            ] as const
          ).map(([title, value]) => (
            <div key={title} className="space-y-1">
              <h3 className="text-sm font-medium">{title}</h3>
              <pre
                className="max-h-80 overflow-auto rounded bg-muted p-2 text-xs"
                data-testid={`span-${title.toLowerCase()}`}
              >
                {value === null || value === undefined ? "—" : json(value)}
              </pre>
            </div>
          ))}
        </div>
      ) : null}
      <Button variant="outline" onClick={copy} data-testid="copy-trace">
        {copied ? "Copied" : "Copy as JSON"}
      </Button>
    </div>
  );
}
