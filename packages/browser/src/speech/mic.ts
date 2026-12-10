import { toMono16k, trimSilence } from "@workbench/core/engine";
import { err, ok, type Result } from "@workbench/core/result";

/** A recording in progress. `stop` returns 16 kHz mono samples, silence trimmed. */
export interface Recording {
  readonly stop: () => Promise<Result<{ readonly audio: Float32Array; readonly audioMs: number }>>;
}

/** getUserMedia failures, in words a person can act on. */
const micError = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") {
    return err({
      code: "mic_denied",
      message: "Microphone access was denied. Allow it in the address bar, then try again.",
    });
  }
  if (name === "NotFoundError") return err({ code: "no_mic", message: "No microphone found." });
  return err({
    code: "mic_failed",
    message: error instanceof Error ? error.message : String(error),
  });
};

/**
 * Starts recording from the microphone (push-to-talk: call `stop` when the button is
 * released). It records at the mic's own rate with MediaRecorder, decodes, and converts
 * to 16 kHz mono with core's toMono16k. Needs a secure context: localhost or https.
 */
export const startRecording = async (): Promise<Result<Recording>> => {
  if (!navigator.mediaDevices?.getUserMedia) {
    return err({
      code: "insecure",
      message:
        "The microphone needs a secure page: open the app on localhost or https, not a LAN address over http.",
    });
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true },
    });
  } catch (error) {
    return micError(error);
  }
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream);
  recorder.addEventListener("dataavailable", (e) => chunks.push(e.data));
  recorder.start();

  return ok({
    stop: () =>
      new Promise((resolve) => {
        recorder.addEventListener("stop", async () => {
          for (const track of stream.getTracks()) track.stop();
          const bytes = await new Blob(chunks).arrayBuffer();
          if (bytes.byteLength === 0) {
            resolve(
              err({
                code: "too_short",
                message: "Nothing was recorded. Hold the button while you talk.",
              }),
            );
            return;
          }
          const context = new AudioContext();
          try {
            const decoded = await context.decodeAudioData(bytes);
            const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
              decoded.getChannelData(i),
            );
            const audio = trimSilence(toMono16k(channels, decoded.sampleRate));
            resolve(
              audio.length === 0
                ? err({
                    code: "silence",
                    message:
                      "That was silent. Check the microphone, and hold the button while you talk.",
                  })
                : ok({ audio, audioMs: decoded.duration * 1000 }),
            );
          } catch (error) {
            resolve(
              err({
                code: "decode_failed",
                message: error instanceof Error ? error.message : String(error),
              }),
            );
          } finally {
            await context.close();
          }
        });
        recorder.stop();
      }),
  });
};
