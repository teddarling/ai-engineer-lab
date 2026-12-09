import type { GenerateResult } from "@workbench/core/engine";
import { speedOf } from "@workbench/core/engine";
import type { ModelEntry } from "@workbench/core/models";
import { Button } from "@workbench/ui/components/button";
import { Switch } from "@workbench/ui/components/switch";
import { Textarea } from "@workbench/ui/components/textarea";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { ColumnSettings } from "~/features/playground/settings";
import { LONG_SYSTEM_PROMPT, DRAFT_SYSTEM_PROMPT } from "~/features/draft/prompts";
import { TokenBars, type TemplateView } from "./template-viewer";

/** One run in a column, as it streams and once it's done. */
export interface RunView {
  /** Stretch: tokens/sec samples while streaming, for the sparkline. */
  readonly rates?: readonly number[];
  readonly text: string;
  readonly thinking: string;
  readonly result?: GenerateResult;
  readonly traceId?: string;
  readonly error?: string;
}

function Slider(props: {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly onChange: (value: number) => void;
  readonly id: string;
}) {
  return (
    <label className="grid grid-cols-[9rem_1fr_3.5rem] items-center gap-2 text-xs">
      <span className="text-muted-foreground">{props.label}</span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        data-testid={props.id}
      />
      <span className="text-right font-mono">{props.value}</span>
    </label>
  );
}

/** Stretch: tokens/sec over the run, as a tiny line. */
function Sparkline({ rates }: { readonly rates: readonly number[] }) {
  if (rates.length < 2) return null;
  const max = Math.max(...rates, 1);
  const points = rates
    .map((r, i) => `${(i / (rates.length - 1)) * 100},${20 - (r / max) * 18}`)
    .join(" ");
  return (
    <span
      className="inline-flex items-center gap-2 text-xs text-muted-foreground"
      data-testid="sparkline"
    >
      <svg viewBox="0 0 100 20" className="h-5 w-24" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      {rates.at(-1)?.toFixed(0)} tok/s
    </span>
  );
}

/** Stretch: saves this column's settings under a name, for /workbench. */
function SavePreset(props: { readonly onSave: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <span className="flex items-center gap-1">
      <input
        className="w-28 rounded-md border bg-background px-2 py-1 text-xs"
        placeholder="Preset name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label="Preset name"
      />
      <Button
        size="sm"
        variant="outline"
        disabled={!name.trim()}
        onClick={() => props.onSave(name.trim())}
      >
        Save preset
      </Button>
    </span>
  );
}

/** A run's verdict, sent to the M02 review queue. */
function SaveReview(props: {
  readonly onSave: (verdict: "pass" | "fail", note: string) => Promise<string | null>;
}) {
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const save = async (verdict: "pass" | "fail") =>
    setMessage((await props.onSave(verdict, note)) ?? "Saved to the review queue.");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-xs"
        placeholder="One line on why"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        aria-label="Review note"
      />
      <Button size="sm" variant="outline" onClick={() => save("pass")}>
        Pass
      </Button>
      <Button size="sm" variant="outline" onClick={() => save("fail")}>
        Fail
      </Button>
      {message ? <span className="text-xs text-muted-foreground">{message}</span> : null}
    </div>
  );
}

/** One side of the playground: settings, the rendered template, and its runs. */
export function PlaygroundColumn(props: {
  readonly name: "A" | "B";
  readonly settings: ColumnSettings;
  readonly onChange: (settings: ColumnSettings) => void;
  readonly models: readonly ModelEntry[];
  readonly template: TemplateView | null;
  readonly showTemplate: boolean;
  readonly runs: readonly RunView[];
  readonly busy: boolean;
  /** Present when the brief is a golden-set case, so a run can be reviewed. */
  readonly onReview?: (
    run: RunView,
    verdict: "pass" | "fail",
    note: string,
  ) => Promise<string | null>;
  readonly extra?: ReactNode;
  readonly onSavePreset?: (name: string) => void;
}) {
  const { settings, onChange } = props;
  const sampling = (patch: Partial<ColumnSettings["sampling"]>) =>
    onChange({ ...settings, sampling: { ...settings.sampling, ...patch } });
  const done = props.runs.filter((r) => r.result);
  const total = done.reduce(
    (sum, r) => ({
      input: sum.input + (r.result?.usage.inputTokens ?? 0),
      output: sum.output + (r.result?.usage.outputTokens ?? 0),
      reasoning: sum.reasoning + (r.result?.usage.reasoningTokens ?? 0),
    }),
    { input: 0, output: 0, reasoning: 0 },
  );

  return (
    <section className="space-y-3 rounded-lg border p-4" data-testid={`column-${props.name}`}>
      <header className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Column {props.name}</h2>
        <select
          className="rounded-md border bg-background px-2 py-1 text-sm"
          value={settings.modelId}
          onChange={(e) => onChange({ ...settings, modelId: e.target.value })}
          disabled={props.busy}
          aria-label={`Model ${props.name}`}
        >
          {props.models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </header>
      <div className="flex flex-wrap gap-2 text-xs">
        {props.onSavePreset ? <SavePreset onSave={props.onSavePreset} /> : null}
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange({ ...settings, system: DRAFT_SYSTEM_PROMPT })}
        >
          Short prompt
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange({ ...settings, system: LONG_SYSTEM_PROMPT })}
        >
          20-line prompt
        </Button>
      </div>
      <Textarea
        className="min-h-24 font-mono text-xs"
        value={settings.system}
        onChange={(e) => onChange({ ...settings, system: e.target.value })}
        aria-label={`System prompt ${props.name}`}
      />
      <Slider
        label="temperature"
        value={settings.sampling.temperature}
        min={0}
        max={2}
        step={0.1}
        onChange={(v) => sampling({ temperature: v })}
        id={`temperature-${props.name}`}
      />
      <Slider
        label="top_p"
        value={settings.sampling.topP}
        min={0.05}
        max={1}
        step={0.05}
        onChange={(v) => sampling({ topP: v })}
        id={`top-p-${props.name}`}
      />
      <Slider
        label="max_new_tokens"
        value={settings.sampling.maxNewTokens}
        min={16}
        max={1024}
        step={16}
        onChange={(v) => sampling({ maxNewTokens: v })}
        id={`max-tokens-${props.name}`}
      />
      <Slider
        label="repetition_penalty"
        value={settings.sampling.repetitionPenalty}
        min={1}
        max={1.5}
        step={0.05}
        onChange={(v) => sampling({ repetitionPenalty: v })}
        id={`repetition-${props.name}`}
      />
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <label className="flex items-center gap-2">
          <Switch
            checked={settings.thinking}
            onCheckedChange={(on) => onChange({ ...settings, thinking: on })}
          />
          Thinking (Qwen3)
        </label>
        <span title="Transformers.js 4.3 has no seed option, so sampled runs differ every time.">
          Seed: not supported by Transformers.js 4.3
        </span>
      </div>
      {props.showTemplate ? (
        <div className="space-y-2" data-testid={`template-${props.name}`}>
          <pre className="max-h-48 overflow-auto rounded bg-muted p-2 text-xs whitespace-pre-wrap">
            {props.template === null
              ? "…"
              : props.template.ok
                ? props.template.value.text
                : props.template.error.message}
          </pre>
          {props.template?.ok ? (
            <TokenBars
              briefTokens={props.template.value.contentTokens}
              totalTokens={props.template.value.inputTokens}
            />
          ) : null}
        </div>
      ) : null}
      {props.extra}
      <ol className="space-y-3">
        {props.runs.map((run, i) => (
          <li
            key={i}
            className="space-y-1 rounded border p-3 text-sm"
            data-testid={`run-${props.name}`}
          >
            {run.thinking.trim() ? (
              <details className="text-xs text-muted-foreground">
                <summary>Thinking ({run.result?.usage.reasoningTokens ?? "…"} tokens)</summary>
                <p className="whitespace-pre-wrap">{run.thinking.trim()}</p>
              </details>
            ) : null}
            {run.rates && !run.result ? <Sparkline rates={run.rates} /> : null}
            <p className="whitespace-pre-wrap">{run.text || (run.error ? "" : "…")}</p>
            {run.error ? <p className="text-destructive">{run.error}</p> : null}
            {run.result ? (
              <p className="font-mono text-xs text-muted-foreground">
                {run.result.usage.inputTokens} in · {run.result.usage.outputTokens} out ·{" "}
                {run.result.usage.reasoningTokens ?? 0} reasoning · TTFT{" "}
                {Math.round(run.result.ttftMs)} ms ·{" "}
                {speedOf(run.result).outputTokensPerSec.toFixed(0)} tok/s ·{" "}
                {run.result.finishReason}
                {run.traceId ? (
                  <>
                    {" "}
                    ·{" "}
                    <Link className="underline underline-offset-4" to={`/traces/${run.traceId}`}>
                      trace
                    </Link>
                  </>
                ) : null}
              </p>
            ) : null}
            {run.result && props.onReview ? (
              <SaveReview
                onSave={(verdict, note) =>
                  props.onReview?.(run, verdict, note) ?? Promise.resolve(null)
                }
              />
            ) : null}
          </li>
        ))}
      </ol>
      {done.length ? (
        <p className="font-mono text-xs" data-testid={`total-${props.name}`}>
          {done.length} runs · {total.input} in · {total.output} out · {total.reasoning} reasoning
          tokens
        </p>
      ) : null}
    </section>
  );
}
