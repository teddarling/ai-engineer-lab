import { resolve } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import clips from "../../../data/speech/clips.json" with { type: "json" };

// Assessments 02.12 and 02.13 (@model): Chrome's fake microphone plays
// data/speech/brief-01.wav; holding the talk button transcribes it with whisper-base in
// the speech worker, and the transcript fills the brief box.
test("@model push-to-talk with a fake microphone fills the brief", async () => {
  test.setTimeout(10 * 60_000);
  const [clip] = clips.clips;
  if (!clip) throw new Error("data/speech/clips.json has no clips");
  const context = await chromium.launchPersistentContext("node_modules/.cache/e2e-chrome-mic", {
    channel: "chrome",
    baseURL: "http://localhost:5173",
    permissions: ["microphone"],
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${resolve("data/speech", clip.file)}`,
    ],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto("/workbench");
  const talk = page.getByTestId("talk");

  // Warm up: the first press downloads whisper-base and compiles it.
  await talk.hover();
  await page.mouse.down();
  // Chrome's fake microphone starts the clip when the capture device opens, and opening it
  // can take seconds on a cold profile or a busy dev server. Time the hold from there, not
  // from the press, or the release cuts the clip short.
  await expect(talk).toHaveAttribute("data-live", "true", { timeout: 60_000 });
  await page.waitForTimeout(7_500); // the clip is 6.6 s
  await page.mouse.up();
  await expect(page.getByTestId("speech-note")).toContainText("Transcribed", {
    timeout: 9 * 60_000,
  });

  const brief = (await page.getByTestId("brief").inputValue()).toLowerCase();
  for (const word of clip.keywords) expect(brief).toContain(word);
  await context.close();
});
