import { Button } from "@workbench/ui/components/button";
import { Textarea } from "@workbench/ui/components/textarea";
import type { GenerateResult } from "@workbench/core/engine";
import { useState, type ReactNode } from "react";
import { Panel } from "./panel";

/** A generation as the panel shows it: the result, and which device actually ran it. */
export type GenerateOutcome =
  | { readonly ok: true; readonly value: GenerateResult & { readonly ranOn: string } }
  | { readonly ok: false; readonly error: { readonly message: string } };

/** Prompt in, text out, with the token counts and timings under the answer. */
export function GeneratePanel(props: {
  readonly model: string;
  readonly generate: (prompt: string) => Promise<GenerateOutcome>;
  readonly dispose?: () => Promise<void>;
  readonly badge?: ReactNode;
}) {
  const [prompt, setPrompt] = useState("Say hello.");
  const [outcome, setOutcome] = useState<GenerateOutcome | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setOutcome(null);
    setOutcome(await props.generate(prompt));
    setBusy(false);
  };

  return (
    <Panel
      title="First generation"
      description={`${props.model}, in the worker.`}
      badge={props.badge}
    >
      <Textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        aria-label="Prompt"
        data-testid="prompt"
      />
      <div className="flex gap-2">
        <Button onClick={run} disabled={busy} data-testid="generate">
          {busy ? "Generating…" : "Generate"}
        </Button>
        {props.dispose ? (
          <Button variant="outline" onClick={props.dispose} disabled={busy} data-testid="dispose">
            Free GPU memory
          </Button>
        ) : null}
      </div>
      {outcome?.ok ? (
        <div className="space-y-2">
          <p className="whitespace-pre-wrap" data-testid="answer">
            {outcome.value.text}
          </p>
          <p className="font-mono text-xs text-muted-foreground" data-testid="usage">
            {outcome.value.usage.inputTokens} in · {outcome.value.usage.outputTokens} out tokens ·
            first token {Math.round(outcome.value.ttftMs)} ms ·{" "}
            {(outcome.value.durationMs / 1000).toFixed(2)} s on {outcome.value.ranOn}
          </p>
        </div>
      ) : outcome ? (
        <p className="text-destructive" data-testid="generate-error">
          {outcome.error.message}
        </p>
      ) : null}
    </Panel>
  );
}
