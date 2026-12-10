import { Button } from "@workbench/ui/components/button";
import { Textarea } from "@workbench/ui/components/textarea";
import { useState } from "react";
import { Link } from "react-router";

/** One draft waiting for a verdict, or already reviewed. */
export interface ReviewItem {
  readonly caseId: string;
  readonly brief: string;
  readonly tags: readonly string[];
  readonly notes?: string;
  readonly draft: string;
  readonly traceId: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly durationMs: number;
  readonly review?: {
    readonly verdict: string;
    readonly note: string;
    readonly labels: readonly string[];
  };
}

/** A review card: the brief, the draft, its numbers, and pass/fail with a one-line note. */
export function ReviewCard(props: {
  readonly item: ReviewItem;
  readonly onSave: (input: {
    readonly verdict: "pass" | "fail";
    readonly note: string;
    readonly labels: readonly string[];
  }) => Promise<string | null>;
}) {
  const { item } = props;
  const [note, setNote] = useState(item.review?.note ?? "");
  const [labels, setLabels] = useState(item.review?.labels.join(", ") ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = async (verdict: "pass" | "fail") => {
    const parsed = labels
      .split(",")
      .map((l) => l.trim())
      .filter(Boolean);
    setError(await props.onSave({ verdict, note, labels: parsed }));
  };

  return (
    <article className="space-y-3 rounded-lg border p-4 text-sm" data-testid="review-card">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium">
          {item.caseId} <span className="text-muted-foreground">{item.tags.join(" · ")}</span>
        </h3>
        <span className="font-mono text-xs text-muted-foreground">
          {item.inputTokens} in · {item.outputTokens} out · {(item.durationMs / 1000).toFixed(1)} s
          ·{" "}
          <Link className="underline underline-offset-4" to={`/traces/${item.traceId}`}>
            trace
          </Link>
        </span>
      </header>
      <p className="text-muted-foreground">{item.brief}</p>
      {item.notes ? (
        <p className="text-xs text-muted-foreground">Good looks like: {item.notes}</p>
      ) : null}
      <div
        className="max-h-64 overflow-auto rounded bg-muted p-3 whitespace-pre-wrap"
        data-testid="review-draft"
      >
        {item.draft}
      </div>
      <Textarea
        className="min-h-10"
        placeholder="One line on why (required for a fail)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        aria-label="Note"
        data-testid="review-note"
      />
      <input
        className="w-full rounded-md border bg-background px-2 py-1.5"
        placeholder="Failure types, comma-separated: no hook, too long"
        value={labels}
        onChange={(e) => setLabels(e.target.value)}
        aria-label="Labels"
        data-testid="review-labels"
      />
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={() => save("pass")} data-testid="review-pass">
          Pass
        </Button>
        <Button size="sm" variant="outline" onClick={() => save("fail")} data-testid="review-fail">
          Fail
        </Button>
        {item.review ? (
          <span className="text-muted-foreground" data-testid="review-verdict">
            Reviewed: {item.review.verdict}
          </span>
        ) : null}
        {error ? (
          <span className="text-destructive" data-testid="review-error">
            {error}
          </span>
        ) : null}
      </div>
    </article>
  );
}
