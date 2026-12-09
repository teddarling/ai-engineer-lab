// The inference worker. Everything it does lives in @workbench/browser; this file only starts it.
import { createTextRuntime, useLocalOnnxRuntime } from "@workbench/browser/inference";
import { serve } from "@workbench/browser/worker";

useLocalOnnxRuntime(); // ONNX Runtime's WASM comes from this app, not a CDN
serve(self, { text: createTextRuntime() });
