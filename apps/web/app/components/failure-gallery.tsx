import type { ReactNode } from "react";
import { Panel } from "./panel";

/** One raw model output, with the failure type it was given. */
export interface GalleryItem {
  readonly label: string;
  readonly source: string;
  readonly caseId: string;
  readonly text: string;
}

/** One card per failure type: a real output that failed that way, exactly as the model wrote it. */
export function FailureGallery(props: {
  readonly items: readonly GalleryItem[];
  readonly badge?: ReactNode;
}) {
  return (
    <Panel
      title="Failure gallery"
      description="Recorded outputs from data/fixtures/json/, one per failure type."
      badge={props.badge}
    >
      {props.items.length === 0 ? (
        <p className="text-muted-foreground">No failures classified yet.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2" data-testid="failure-gallery">
          {props.items.map((item) => (
            <figure key={item.label} className="space-y-1 rounded-md border p-3">
              <figcaption className="flex justify-between font-mono text-xs">
                <strong data-testid="failure-label">{item.label}</strong>
                <span className="text-muted-foreground">
                  {item.source} · {item.caseId}
                </span>
              </figcaption>
              <pre className="max-h-48 overflow-auto text-xs whitespace-pre-wrap">
                {item.text.length > 600 ? `${item.text.slice(0, 600)}…` : item.text}
              </pre>
            </figure>
          ))}
        </div>
      )}
    </Panel>
  );
}
