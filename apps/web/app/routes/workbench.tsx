import { fitsContext, promptOverhead } from "@workbench/core/engine";
import { findModel, REGISTRY, STARTER_MODEL_ID } from "@workbench/core/models";
import { CourseBadge } from "@workbench/ui/components/course-badge";
import { useMemo, useState } from "react";
import { BriefForm } from "~/components/brief-form";
import { Panel } from "~/components/panel";
import { TemplateViewer, TokenBars } from "~/components/template-viewer";
import { courseMeta } from "~/course-meta";
import { useCourseMode } from "~/course-mode";
import { buildDraftMessages, PROMPT_VERSION } from "~/features/draft/prompts";
import { usePromptViews } from "~/features/draft/usePromptView";

export const course = courseMeta("M02", "Workbench");

/** Room we leave for the draft. Lesson 02-03 turns this into the draft preset. */
const MAX_NEW_TOKENS = 400;

/** Every text model in the registry: the same brief through each one's template and tokenizer. */
const TEXT_MODELS = REGISTRY.filter((m) => m.task === "text-generation");

/** /workbench: the app. A brief goes in, a draft script comes out. It grows every module. */
export default function Workbench() {
  const { on } = useCourseMode();
  const badge = on ? <CourseBadge {...course} /> : null;
  const [brief, setBrief] = useState(
    "60-second video for first-time balcony gardeners: three herbs that survive a small, sunny balcony.",
  );
  const [shown, setShown] = useState<string>(STARTER_MODEL_ID);

  const messages = useMemo(() => buildDraftMessages(brief || " "), [brief]);
  const briefOnly = useMemo(() => [{ role: "user" as const, content: brief || " " }], [brief]);
  const views = usePromptViews(
    TEXT_MODELS.map((m) => m.id),
    messages,
  );
  const briefViews = usePromptViews([STARTER_MODEL_ID], briefOnly);

  const starter = findModel(STARTER_MODEL_ID);
  const view = views[STARTER_MODEL_ID];
  const briefTokens = briefViews[STARTER_MODEL_ID];
  const budget =
    view?.ok && starter?.contextLength
      ? fitsContext(view.value.inputTokens, starter.contextLength, MAX_NEW_TOKENS)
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
      <BriefForm brief={brief} onBriefChange={setBrief} status={status} badge={badge} />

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
