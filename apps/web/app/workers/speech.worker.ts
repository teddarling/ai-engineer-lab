// The speech worker: speech-to-text, apart from the text worker so a long generation
// doesn't block transcription. Lesson 02-05 gives it a model; until then it only says so.
self.addEventListener("message", () => {
  self.postMessage({ type: "error", requestId: null, message: "Speech arrives in lesson 02-05." });
});
