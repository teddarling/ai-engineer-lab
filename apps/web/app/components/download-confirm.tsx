import { Button } from "@workbench/ui/components/button";
import { formatBytes } from "./model-pack-card";

/** A big download waiting for a yes. */
export interface DownloadQuestion {
  readonly label: string;
  readonly bytes: number;
}

/** The size, before an opt-in model downloads. It advises: both answers are always available. */
export function DownloadConfirm(props: {
  readonly question: DownloadQuestion;
  readonly onAnswer: (yes: boolean) => void;
}) {
  return (
    <div
      className="space-y-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm"
      data-testid="download-confirm"
    >
      <p>
        {props.question.label} isn't downloaded yet: it's {formatBytes(props.question.bytes)}. Check
        your disk has room. It can take a long time.
      </p>
      <div className="flex gap-2">
        <Button onClick={() => props.onAnswer(true)} data-testid="download-confirm-yes">
          Download it
        </Button>
        <Button
          variant="outline"
          onClick={() => props.onAnswer(false)}
          data-testid="download-confirm-no"
        >
          Not now
        </Button>
      </div>
    </div>
  );
}
