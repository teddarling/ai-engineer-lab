import { Button } from "@workbench/ui/components/button";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Panel } from "./panel";

/**
 * A spinner drawn by JavaScript on every animation frame, so it stops whenever the
 * main thread is busy. (A CSS spinner wouldn't: the browser animates it on another
 * thread.) It also shows the longest gap between two frames.
 */
function FrameSpinner({ onGap }: { readonly onGap: (ms: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      onGap(now - last);
      last = now;
      if (ref.current) ref.current.style.transform = `rotate(${(now / 3) % 360}deg)`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onGap]);
  return (
    <div
      ref={ref}
      className="size-10 rounded-full border-4 border-muted border-t-primary"
      data-testid="frame-spinner"
    />
  );
}

/** Blocks the main thread, or the worker, for two seconds, and shows which one freezes the page. */
export function BusyPanel(props: {
  readonly blockMain: (ms: number) => void;
  readonly blockWorker: (ms: number) => Promise<void>;
  readonly badge?: ReactNode;
}) {
  const longest = useRef(0);
  const [shown, setShown] = useState<{ readonly where: string; readonly gapMs: number } | null>(
    null,
  );
  const [running, setRunning] = useState(false);
  const onGap = useRef((ms: number) => {
    longest.current = Math.max(longest.current, ms);
  }).current;

  const run = async (where: "main thread" | "worker", block: () => void | Promise<void>) => {
    setRunning(true);
    longest.current = 0;
    // Wait two frames so the button's pressed state paints before we block.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await block();
    await new Promise((r) => setTimeout(r, 100));
    setShown({ where, gapMs: longest.current });
    setRunning(false);
  };

  return (
    <Panel
      title="Main thread vs worker"
      description="Block one of them for 2 seconds and watch the spinner."
      badge={props.badge}
    >
      <div className="flex items-center gap-4">
        <FrameSpinner onGap={onGap} />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={running}
            onClick={() => run("main thread", () => props.blockMain(2000))}
          >
            Block the main thread for 2 s
          </Button>
          <Button
            variant="outline"
            disabled={running}
            onClick={() => run("worker", () => props.blockWorker(2000))}
          >
            Block the worker for 2 s
          </Button>
        </div>
      </div>
      <p className="font-mono" data-testid="busy-result">
        {shown
          ? `Blocked the ${shown.where}: longest frame gap ${Math.round(shown.gapMs)} ms`
          : "Longest frame gap: —"}
      </p>
    </Panel>
  );
}
