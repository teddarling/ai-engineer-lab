import { detectCapabilities } from "@workbench/browser/capabilities";
import { renderPrompt } from "@workbench/browser/inference";
import { startRecording } from "@workbench/browser/speech";
import {
  finishThinking,
  initialThinkState,
  thinkStep,
  type TextEngine,
} from "@workbench/core/engine";
import {
  chooseRuntime,
  findModel,
  REGISTRY,
  toProfile,
  type ModelEntry,
} from "@workbench/core/models";
import { datasetId, loadDataset, saveReview } from "@workbench/evals";
import { Button } from "@workbench/ui/components/button";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { Switch } from "@workbench/ui/components/switch";
import { Textarea } from "@workbench/ui/components/textarea";
import { useEffect, useState } from "react";
import golden from "../../../../data/briefs.golden.json";
import { PlaygroundColumn, type RunView } from "~/components/playground-column";
import type { TemplateView } from "~/components/template-viewer";
import { Worksheet, type WorksheetTask } from "~/components/worksheet";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { getDb } from "~/database";
import { getTextEngine } from "~/engines";
import { EVAL_CASE_SPAN } from "~/features/evals/run-golden";
import { diffWords } from "~/features/playground/diff";
import { savePreset } from "~/features/playground/presets";
import { createScriptedEngine, scriptedRender } from "~/features/playground/scripted-engine";
import {
  columnMessages,
  columnRequest,
  DEFAULT_COLUMN,
  type ColumnSettings,
} from "~/features/playground/settings";
import { getForceWasm } from "~/force-wasm";
import { getInferenceClient } from "~/inference-client";
import { getSttEngine } from "~/speech";
import { getTracer } from "~/tracer";
import type { Route } from "./+types/labs.02-prompts-streaming";

export const course = courseMeta("M02", "Prompt playground");

const RUNS = 5;
// Every text model in the registry, so anything /setup can download can be compared.
const MODELS = REGISTRY.filter((m) => m.task === "text-generation");
const GOLDEN = (() => {
  const loaded = loadDataset(golden);
  if (!loaded.ok) throw new Error(loaded.error.message); // a bug in the repo's data
  return { id: datasetId(loaded.value), cases: loaded.value.cases };
})();

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  // `?engine=scripted` swaps in a scripted engine: the smoke test runs with no model.
  const scripted = new URL(request.url).searchParams.get("engine") === "scripted";
  return { scripted, profile: toProfile(await detectCapabilities({ forcedWasm: getForceWasm() })) };
}

const TASKS: readonly WorksheetTask[] = [
  {
    change: "A: the short system prompt. B: the 20-line prompt. Same brief, Qwen3-0.6B, Run ×5.",
    predict: "Which follows the format better?",
    record:
      "How many runs in each column would you pass? How many extra input tokens does the long prompt cost, every call?",
  },
  {
    change: "Temperature 0 in A, 1.2 in B.",
    predict: "How many distinct drafts in each column?",
    record:
      "Count them. Transformers.js 4.3 has no seed, so B differs every run; note that A doesn't.",
  },
  {
    change: "Lower max_new_tokens until drafts get cut off.",
    predict: "At what number does it start cutting?",
    record:
      'Record it, and the token count of a full draft. Cut drafts end with finishReason "length".',
  },
  {
    change: "Thinking on in B (Qwen3).",
    predict: "Better drafts? How much slower?",
    record:
      "Record reasoning tokens, output tokens, time, and your pass count. Work out reasoning tokens per passing draft.",
  },
  {
    change: "Same settings, Qwen3 in A and Granite in B, Show template on.",
    predict: "How different is the rendered text?",
    record:
      "Note two differences in the templates, and the input tokens for each: same messages, different counts.",
  },
  {
    change: "Speak 3 golden briefs with push-to-talk, then run the spoken and the typed versions.",
    predict: "How many words will the transcript get wrong? Will the drafts differ?",
    record:
      "Record transcript errors and transcribe time, and whether both drafts get the same verdict.",
  },
];

/** Lab 02: Prompt playground. */
export default function Lab02({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const { scripted, profile } = loaderData;
  const [brief, setBrief] = useState(GOLDEN.cases[0]?.input.brief ?? "");
  const [caseId, setCaseId] = useState<string | null>(GOLDEN.cases[0]?.id ?? null);
  const [columns, setColumns] = useState<Record<"A" | "B", ColumnSettings>>({
    A: DEFAULT_COLUMN,
    B: DEFAULT_COLUMN,
  });
  const [runs, setRuns] = useState<Record<"A" | "B", readonly RunView[]>>({ A: [], B: [] });
  const [showTemplate, setShowTemplate] = useState(false);
  const [templates, setTemplates] = useState<Record<string, TemplateView | null>>({});
  const [busy, setBusy] = useState(false);
  const [talking, setTalking] = useState<Promise<
    Awaited<ReturnType<typeof startRecording>>
  > | null>(null);
  const [speechNote, setSpeechNote] = useState<string | null>(null);

  // Show template: render each column's messages with its own model's template.
  useEffect(() => {
    if (!showTemplate) return;
    let cancelled = false;
    void Promise.all(
      (["A", "B"] as const).map(async (name) => {
        const messages = columnMessages(columns[name], brief || " ");
        const view: TemplateView = scripted
          ? { ok: true, value: scriptedRender(messages) }
          : await renderPrompt(getInferenceClient(), columns[name].modelId, messages);
        return [name, view] as const;
      }),
    ).then((entries) => !cancelled && setTemplates(Object.fromEntries(entries)));
    return () => void (cancelled = true);
  }, [showTemplate, columns, brief, scripted]);

  const engineFor = async (model: ModelEntry): Promise<TextEngine> =>
    scripted ? createScriptedEngine(model.id) : getTextEngine(model, chooseRuntime(profile, model));

  /** Runs one column 5 times, streaming each run into its card. One trace per run. */
  const runColumn = async (name: "A" | "B") => {
    const settings = columns[name];
    const model = findModel(settings.modelId) as ModelEntry;
    // getTextEngine disposes the other column's model first: two at once can run a G1 machine out of memory.
    const engine = await engineFor(model);
    const loaded = await engine.load();
    if (!loaded.ok) {
      setRuns((r) => ({ ...r, [name]: [{ text: "", thinking: "", error: loaded.error.message }] }));
      return;
    }
    const update = (i: number, view: RunView) =>
      setRuns((r) => ({ ...r, [name]: r[name].map((old, j) => (j === i ? view : old)) }));
    setRuns((r) => ({
      ...r,
      [name]: Array.from({ length: RUNS }, () => ({ text: "", thinking: "" })),
    }));
    for (let i = 0; i < RUNS; i++) {
      // A run on a golden brief is traced as an eval case, so it shows up in /evals too.
      const asCase = caseId !== null;
      await getTracer().span(
        asCase ? EVAL_CASE_SPAN : "playground.run",
        asCase ? "eval" : "app",
        async (span) => {
          span.set({
            "workbench.column": name,
            ...(asCase ? { "workbench.dataset": GOLDEN.id, "workbench.case_id": caseId } : {}),
          });
          span.setInput({ brief });
          let split = initialThinkState;
          // Stretch: live tokens/sec, from the token counts the worker sends with each batch.
          let tokens = 0;
          let firstAt: number | undefined;
          const rates: number[] = [];
          for await (const chunk of engine.stream({
            ...columnRequest(settings, brief),
            traceContext: span,
          })) {
            if (chunk.type === "token") {
              split = thinkStep(split, chunk.text);
              const now = performance.now();
              firstAt ??= now;
              tokens += chunk.tokens ?? 0;
              if (now > firstAt) rates.push((tokens / (now - firstAt)) * 1000);
              update(i, { text: split.answer, thinking: split.thinking, rates: [...rates] });
            }
            if (chunk.type === "done") {
              split = finishThinking(split);
              span.setOutput(split.answer);
              update(i, {
                text: split.answer,
                thinking: split.thinking,
                result: chunk.result,
                traceId: span.traceId,
              });
            }
            if (chunk.type === "error") {
              span.fail(chunk.message);
              update(i, { text: split.answer, thinking: split.thinking, error: chunk.message });
            }
          }
        },
      );
    }
  };

  const runBoth = async () => {
    setBusy(true);
    // One column after the other, never both at once.
    await runColumn("A");
    await runColumn("B");
    await getTracer().flush();
    setBusy(false);
  };

  const review = caseId
    ? async (run: RunView, verdict: "pass" | "fail", note: string) => {
        if (!run.traceId) return "This run has no trace yet.";
        const saved = await saveReview(await getDb(), {
          traceId: run.traceId,
          datasetId: GOLDEN.id,
          caseId,
          verdict,
          note,
          labels: [],
        });
        return saved.ok ? null : saved.error.message;
      }
    : undefined;

  // Stretch: compare any two runs word by word.
  const allRuns = (["A", "B"] as const).flatMap((name) =>
    runs[name].map((run, i) => ({ key: `${name}${i + 1}`, run })),
  );
  const [pair, setPair] = useState<readonly [string, string]>(["A1", "B1"]);
  const left = allRuns.find((r) => r.key === pair[0])?.run.text ?? "";
  const right = allRuns.find((r) => r.key === pair[1])?.run.text ?? "";

  const startTalk = () => {
    setSpeechNote(null);
    setTalking(startRecording());
  };
  const stopTalk = async () => {
    const started = await talking;
    setTalking(null);
    if (!started?.ok) return setSpeechNote(started?.error.message ?? null);
    const recorded = await started.value.stop();
    if (!recorded.ok) return setSpeechNote(recorded.error.message);
    const transcript = await getSttEngine(profile).transcribe(recorded.value.audio);
    if (!transcript.ok) return setSpeechNote(transcript.error.message);
    setBrief(transcript.value.text);
    setSpeechNote(
      `Spoken: ${Math.round(transcript.value.transcribeMs)} ms to transcribe on ${transcript.value.device}.`,
    );
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Lab 02: Prompt playground {badge}
        </h1>
        <p className="text-muted-foreground">
          Two columns, the same brief. Every run is traced, so you compare the outputs and the
          numbers behind them.
          {scripted ? " (Scripted engine: no model.)" : ""}
        </p>
      </header>
      <Worksheet tasks={TASKS} />
      <section className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
            value={caseId ?? ""}
            onChange={(e) => {
              const picked = GOLDEN.cases.find((c) => c.id === e.target.value);
              setCaseId(picked?.id ?? null);
              if (picked) setBrief(picked.input.brief);
            }}
            aria-label="Golden brief"
            data-testid="golden-brief"
          >
            <option value="">Your own brief</option>
            {GOLDEN.cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id}: {c.input.brief.slice(0, 60)}…
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            onPointerDown={startTalk}
            onPointerUp={stopTalk}
            data-testid="lab-talk"
          >
            {talking ? "Listening…" : "Hold to talk"}
          </Button>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Switch
              checked={showTemplate}
              onCheckedChange={setShowTemplate}
              data-testid="show-template"
            />
            Show template
          </label>
          <Button onClick={runBoth} disabled={busy || !brief.trim()} data-testid="run-x5">
            {busy ? "Running…" : `Run ×${RUNS}`}
          </Button>
        </div>
        <Textarea
          value={brief}
          onChange={(e) => {
            setBrief(e.target.value);
            setCaseId(null);
          }}
          aria-label="Brief"
          data-testid="lab-brief"
        />
        {speechNote ? <p className="text-xs text-muted-foreground">{speechNote}</p> : null}
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        {(["A", "B"] as const).map((name) => (
          <PlaygroundColumn
            key={name}
            name={name}
            settings={columns[name]}
            onChange={(settings) => setColumns((c) => ({ ...c, [name]: settings }))}
            models={MODELS}
            template={templates[name] ?? null}
            showTemplate={showTemplate}
            runs={runs[name]}
            busy={busy}
            onReview={review}
            onSavePreset={(presetName) => savePreset(presetName, columns[name])}
          />
        ))}
      </div>
      {allRuns.length ? (
        <section className="space-y-3 rounded-lg border p-4" data-testid="diff">
          <div className="flex items-center gap-2 text-sm">
            <span>Compare</span>
            {[0, 1].map((side) => (
              <select
                key={side}
                className="rounded-md border bg-background px-2 py-1"
                value={pair[side]}
                onChange={(e) =>
                  setPair(side === 0 ? [e.target.value, pair[1]] : [pair[0], e.target.value])
                }
                aria-label={side === 0 ? "First run" : "Second run"}
              >
                {allRuns.map((r) => (
                  <option key={r.key}>{r.key}</option>
                ))}
              </select>
            ))}
          </div>
          <p className="text-sm leading-relaxed">
            {diffWords(left, right).map((part, i) => (
              <span
                key={i}
                className={
                  part.kind === "added"
                    ? "bg-primary/20"
                    : part.kind === "removed"
                      ? "text-muted-foreground line-through"
                      : ""
                }
              >
                {part.word}{" "}
              </span>
            ))}
          </p>
        </section>
      ) : null}
    </main>
  );
}
