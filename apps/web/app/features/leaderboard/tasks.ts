import type { WorksheetTask } from "~/components/worksheet";

export const TASKS: readonly WorksheetTask[] = [
  {
    change: "Queue the smallest model with all three strategies.",
    predict: "Which strategy wins, and by how much?",
    record:
      "Record pass rate and seconds per case. Then score by durationWithin: does the same one still win?",
  },
  {
    change:
      "Queue the biggest model you think fits (preflight is advice) with Prompt v2, and the smallest with Constrained.",
    predict: "Will the big one win?",
    record:
      "Pick both as A and B and compare. Which cases did each fix that the other didn't, and on which scorer?",
  },
  {
    change: "Run one model with two weights: q4, then q8 (or q4f16 with shader-f16).",
    predict: "Does quantization change quality, speed, or both?",
    record: "Record both rows, with the size of the weights and the warm load time.",
  },
  {
    change: "Run Qwen3 4B with thinking off, then on.",
    predict: "Is the extra time worth it for this task?",
    record: "Record reasoning tokens, output tokens, and pass rate. One line: worth it or not?",
  },
  {
    change: "Sort by tokens per pass, then turn on a hosted price.",
    predict: "Is the most accurate model also the most token-efficient?",
    record:
      "Record the top three by tokens per pass, and what 1,000 drafts would cost, with the price's as-of date.",
  },
  {
    change: "Find the dots nothing beats on both axes: none is faster and better.",
    predict: "How many will there be?",
    record:
      "For this task on this machine: which model do you keep loaded, and which do you load only when needed? Use the load times to say why.",
  },
  {
    change: "Run the smallest model once on WASM, and compare with the reference rows.",
    predict: "How much slower is WASM? Where does your best row rank against the M4 Max?",
    record: "Record the gap, the WASM tokens/sec, and which strategy closed most of the gap.",
  },
];
