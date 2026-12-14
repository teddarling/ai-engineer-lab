import { Button } from "@workbench/ui/components/button";

/** Hold to talk: press to start recording, release to stop and transcribe. */
export function TalkButton(props: {
  readonly state: "idle" | "recording" | "transcribing";
  /** The microphone is open and recording (getUserMedia can take a moment after the press). */
  readonly live?: boolean;
  /** "Hold to talk (downloads 142 MB once)" until the model is loaded. */
  readonly label: string;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly disabled?: boolean;
}) {
  return (
    <Button
      variant={props.state === "recording" ? "default" : "outline"}
      disabled={props.disabled || props.state === "transcribing"}
      onPointerDown={(e) => {
        // Capture the pointer, so the release reaches this button even if the pointer
        // has moved off it (the label changes length while recording).
        e.currentTarget.setPointerCapture(e.pointerId);
        props.onStart();
      }}
      onPointerUp={props.onStop}
      onPointerCancel={props.onStop}
      data-testid="talk"
      data-state={props.state}
      data-live={props.live ? "true" : "false"}
    >
      {props.state === "recording"
        ? "Listening… release to stop"
        : props.state === "transcribing"
          ? "Transcribing…"
          : props.label}
    </Button>
  );
}
