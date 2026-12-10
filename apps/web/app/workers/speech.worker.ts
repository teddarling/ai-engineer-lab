// The speech worker: speech-to-text, apart from the text worker so a long generation
// doesn't block transcription. Everything it does lives in @workbench/browser.
import { useLocalOnnxRuntime } from "@workbench/browser/inference";
import { createSpeechRuntime } from "@workbench/browser/speech";
import { serve } from "@workbench/browser/worker";

useLocalOnnxRuntime();
serve(self, { speech: createSpeechRuntime() });
