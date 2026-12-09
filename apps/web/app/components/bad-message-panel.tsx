import { Button } from "@workbench/ui/components/button";
import { useState, type ReactNode } from "react";
import { Panel } from "./panel";

/** Posts a malformed message to the worker and shows what comes back. */
export function BadMessagePanel({
  send,
  badge,
}: {
  readonly send: () => Promise<unknown>;
  readonly badge?: ReactNode;
}) {
  const [reply, setReply] = useState<unknown>(null);
  return (
    <Panel
      title="Bad message"
      description="What happens when something invalid crosses the boundary?"
      badge={badge}
    >
      <Button variant="outline" onClick={async () => setReply(await send())}>
        Send a bad message
      </Button>
      <pre
        className="max-h-72 overflow-auto rounded-md bg-muted p-3 font-mono text-xs break-words whitespace-pre-wrap"
        data-testid="bad-message-reply"
      >
        {reply === null ? "No reply yet." : JSON.stringify(reply, null, 2)}
      </pre>
    </Panel>
  );
}
