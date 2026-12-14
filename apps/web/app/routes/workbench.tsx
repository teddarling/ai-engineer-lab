import { detectCapabilities } from "@workbench/browser/capabilities";
import { startRecording, type Recording } from "@workbench/browser/speech";
import { fitsContext, promptOverhead, SAMPLING_PRESETS, speedOf } from "@workbench/core/engine";
import {
  chooseRuntime,
  findModel,
  REGISTRY,
  STARTER_MODEL_ID,
  toProfile,
  type ModelEntry,
} from "@workbench/core/models";
import { Button } from "@workbench/ui/components/button";
import { Switch } from "@workbench/ui/components/switch";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { generateObject } from "@workbench/core/structured";
import { useMemo, useRef, useState } from "react";
import { BriefForm } from "~/components/brief-form";
import { DraftView } from "~/components/draft-view";
import { formatBytes } from "~/components/model-pack-card";
import { TalkButton } from "~/components/talk-button";
import { ThinkingPanel } from "~/components/thinking-panel";
import { Panel } from "~/components/panel";
import { PlanCards, type PlanView } from "~/components/plan-cards";
import { getTextEngine } from "~/engines";
import { TemplateViewer, TokenBars } from "~/components/template-viewer";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { buildDraftMessages, buildJsonMessages, PROMPT_VERSION } from "~/features/draft/prompts";
import { ScriptPlanSchema } from "~/features/draft/script-plan";
import { useDraftStream } from "~/features/draft/useDraftStream";
import { usePromptViews } from "~/features/draft/usePromptView";
import { getForceWasm } from "~/force-wasm";
import { getSttEngine, SPEECH_MODEL_ID } from "~/speech";
import { getTracer } from "~/tracer";
import type { Route } from "./+types/workbench";

export const course = courseMeta("M02", "Workbench");

/** Thinking spends tokens before the answer starts, so it gets a bigger budget. */
const THINKING_SAMPLING = { ...SAMPLING_PRESETS.draft, maxNewTokens: 1024 } as const;

/** The device check, so the draft runs on the right device and weights. */
export async function clientLoader() {
  return { profile: toProfile(await detectCapabilities({ forcedWasm: getForceWasm() })) };
}

const STATUS: Record<string, string> = {
  idle: "Ready.",
  loading: "Loading the model…",
  streaming: "Writing…",
  done: "Done.",
  aborted: "Stopped. The partial draft is kept.",
  error: "Something went wrong.",
};

/** Every text model in the registry: the same brief through each one's template and tokenizer. */
const TEXT_MODELS = REGISTRY.filter((m) => m.task === "text-generation");

/** /workbench: the app. A brief goes in, a draft script comes out. It grows every module. */
export default function Workbench({ loaderData }: Route.ComponentProps) {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const [brief, setBrief] = useState(
    "60-second video for first-time balcony gardeners: three herbs that survive a small, sunny balcony.",
  );
  const [shown, setShown] = useState<string>(STARTER_MODEL_ID);
  const [thinking, setThinking] = useState(false);
  const [source, setSource] = useState<"typed" | "spoken">("typed");
  const [talk, setTalk] = useState<"idle" | "recording" | "transcribing">("idle");
  const [micLive, setMicLive] = useState(false);
  const [speechNote, setSpeechNote] = useState<string | null>(null);
  const recording = useRef<Promise<Awaited<ReturnType<typeof startRecording>>> | null>(null);
  const sampling = thinking ? THINKING_SAMPLING : SAMPLING_PRESETS.draft;

  const messages = useMemo(() => buildDraftMessages(brief || " "), [brief]);
  const briefOnly = useMemo(() => [{ role: "user" as const, content: brief || " " }], [brief]);
  const views = usePromptViews(
    TEXT_MODELS.map((m) => m.id),
    messages,
  );
  const briefViews = usePromptViews([STARTER_MODEL_ID], briefOnly);

  const starter = findModel(STARTER_MODEL_ID);
  const { state, draft, stop } = useDraftStream({
    model: starter as ModelEntry,
    profile: loaderData.profile,
    sampling,
    thinking,
  });
  const [plan, setPlan] = useState<{ value: PlanView | null; stats?: string; error?: string }>({
    value: null,
  });
  const [planning, setPlanning] = useState(false);
  const busy = state.status === "loading" || state.status === "streaming" || planning;

  /** The brief as a typed ScriptPlan: prompt v2, repair, and up to 2 retries with Zod feedback. */
  const makePlan = async () => {
    setPlanning(true);
    const model = starter as ModelEntry;
    const engine = await getTextEngine(model, chooseRuntime(loaderData.profile, model));
    const loaded = await engine.load();
    const result = loaded.ok
      ? await generateObject(engine, ScriptPlanSchema, {
          messages: buildJsonMessages(brief, "json-v2"),
          strategy: "repair",
          maxRetries: 2,
          sampling: SAMPLING_PRESETS.extract,
          tracer: getTracer(),
        })
      : null;
    setPlanning(false);
    if (!result)
      return setPlan({ value: null, error: loaded.ok ? undefined : loaded.error.message });
    const stats = `${result.attempts.length} attempt${result.attempts.length > 1 ? "s" : ""} · ${result.usage.totalTokens} tokens`;
    setPlan(
      result.ok
        ? { value: result.value, stats }
        : { value: null, stats, error: result.error.message },
    );
  };
  const result = state.result;
  // Push-to-talk: record while the button is held, then transcribe in the speech worker.
  // The transcript fills the brief box for editing: it's input, not truth.
  const speechModel = findModel(SPEECH_MODEL_ID);
  const speechSize = speechModel?.dtypes.q4 ?? 0;
  const startTalk = () => {
    setSpeechNote(null);
    setTalk("recording");
    recording.current = startRecording();
    void recording.current.then((r) => setMicLive(r.ok));
  };
  const stopTalk = async () => {
    const started = await recording.current;
    recording.current = null;
    setMicLive(false);
    if (!started) return;
    if (!started.ok) {
      setTalk("idle");
      setSpeechNote(started.error.message);
      return;
    }
    setTalk("transcribing");
    const recorded = await (started.value as Recording).stop();
    if (!recorded.ok) {
      setTalk("idle");
      setSpeechNote(recorded.error.message);
      return;
    }
    const transcript = await getSttEngine(loaderData.profile).transcribe(recorded.value.audio);
    setTalk("idle");
    if (!transcript.ok) {
      setSpeechNote(transcript.error.message);
      return;
    }
    setBrief(transcript.value.text);
    setSource("spoken");
    setSpeechNote(
      `Transcribed ${(transcript.value.audioMs / 1000).toFixed(1)} s of audio in ${Math.round(transcript.value.transcribeMs)} ms on ${transcript.value.device}. Edit it if it misheard.`,
    );
  };

  const reasoning = result?.usage.reasoningTokens ?? 0;
  const stats = result
    ? [
        `${result.usage.inputTokens} in · ${result.usage.outputTokens} out tokens`,
        reasoning ? `(${reasoning} of them thinking)` : "",
        `· first token ${Math.round(result.ttftMs)} ms · ${speedOf(result).outputTokensPerSec.toFixed(0)} tokens/sec · ${(result.durationMs / 1000).toFixed(1)} s · ${result.finishReason}`,
        result.finishReason === "length" ? "· cut off at max_new_tokens" : "",
      ]
        .filter(Boolean)
        .join(" ")
    : undefined;
  const view = views[STARTER_MODEL_ID];
  const briefTokens = briefViews[STARTER_MODEL_ID];
  const budget =
    view?.ok && starter?.contextLength
      ? fitsContext(view.value.inputTokens, starter.contextLength, sampling.maxNewTokens)
      : null;

  const status =
    view?.ok && briefTokens?.ok ? (
      <div className="space-y-1">
        <TokenBars
          briefTokens={briefTokens.value.contentTokens}
          totalTokens={view.value.inputTokens}
          contextLength={starter?.contextLength}
        />
        {budget && !budget.ok ? (
          <p className="text-destructive" data-testid="budget">
            {budget.error.message}
          </p>
        ) : null}
      </div>
    ) : (
      <p className="font-mono text-xs text-muted-foreground">Counting tokens…</p>
    );

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
          Workbench {badge}
        </h1>
        <p className="text-muted-foreground">
          Write a brief, and get a draft video script. Prompt {PROMPT_VERSION}.
        </p>
      </header>
      <BriefForm
        brief={brief}
        onBriefChange={setBrief}
        status={
          <>
            {status}
            {speechNote ? (
              <p className="text-xs text-muted-foreground" data-testid="speech-note">
                {speechNote}
              </p>
            ) : null}
          </>
        }
        actions={
          <>
            <Button
              onClick={() => draft(brief, source)}
              disabled={busy || !brief.trim() || budget?.ok === false}
              data-testid="draft"
            >
              Draft
            </Button>
            <Button variant="outline" onClick={stop} disabled={!busy} data-testid="stop">
              Stop
            </Button>
            <TalkButton
              state={talk}
              live={micLive}
              label={`Hold to talk (${formatBytes(speechSize)} model, downloaded once)`}
              onStart={startTalk}
              onStop={stopTalk}
              disabled={busy}
            />
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch
                checked={thinking}
                onCheckedChange={setThinking}
                disabled={busy}
                data-testid="thinking-toggle"
              />
              Thinking
            </label>
          </>
        }
        badge={badge}
      />
      <DraftView
        status={STATUS[state.status] ?? state.status}
        text={state.text}
        stats={stats}
        error={state.error}
        thinking={
          <ThinkingPanel
            thinking={state.thinking.trim()}
            active={state.isThinking}
            tokens={reasoning}
          />
        }
        badge={badge}
      />

      <PlanCards
        plan={plan.value}
        stats={plan.stats}
        error={plan.error}
        actions={
          <Button
            variant="outline"
            onClick={() => void makePlan()}
            disabled={busy || !brief.trim()}
            data-testid="make-plan"
          >
            Make a script plan
          </Button>
        }
        badge={badge}
      />

      <Panel
        title="Same brief, different tokenizers"
        description="System prompt plus brief, through each model's tokenizer and template. Each splits text its own way: compare tasks, not raw counts."
        badge={badge}
      >
        <table className="w-full font-mono text-xs" data-testid="tokenizer-counts">
          <thead className="text-left font-sans text-muted-foreground">
            <tr>
              <th className="py-1.5 pr-3 font-medium">Model</th>
              <th className="py-1.5 pr-3 text-right font-medium">Message text</th>
              <th className="py-1.5 pr-3 text-right font-medium">Template markers</th>
              <th className="py-1.5 pr-3 text-right font-medium">Total input</th>
              <th className="py-1.5 text-right font-medium">Markers share</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {TEXT_MODELS.map((m) => {
              const v = views[m.id];
              const overhead = v?.ok
                ? promptOverhead({
                    totalInputTokens: v.value.inputTokens,
                    contentTokens: v.value.contentTokens,
                  })
                : null;
              return (
                <tr key={m.id} data-testid="tokenizer-row">
                  <td className="py-1.5 pr-3 font-sans">
                    <button
                      type="button"
                      className={
                        m.id === shown
                          ? "font-medium underline underline-offset-4"
                          : "underline-offset-4 hover:underline"
                      }
                      onClick={() => setShown(m.id)}
                    >
                      {m.label}
                    </button>
                  </td>
                  <td className="py-1.5 pr-3 text-right">{v?.ok ? v.value.contentTokens : "…"}</td>
                  <td className="py-1.5 pr-3 text-right">
                    {overhead ? overhead.overheadTokens : "…"}
                  </td>
                  <td className="py-1.5 pr-3 text-right">{v?.ok ? v.value.inputTokens : "…"}</td>
                  <td className="py-1.5 text-right">
                    {overhead ? `${overhead.overheadPct.toFixed(0)}%` : "…"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>

      <TemplateViewer
        title={`What ${findModel(shown)?.label ?? shown} sees`}
        messages={messages}
        view={views[shown] ?? null}
        badge={badge}
      />
    </main>
  );
}
