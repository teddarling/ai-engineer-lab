/** The layers the lab compares, one more at a time. */
export const STRATEGIES = [
  { id: "v1", label: "Prompt v1", prompt: "json-v1", strategy: "prompt", retries: 0 },
  {
    id: "v2",
    label: "Prompt v2 (schema in the prompt)",
    prompt: "json-v2",
    strategy: "prompt",
    retries: 0,
  },
  { id: "repair", label: "v2 + repair", prompt: "json-v2", strategy: "repair", retries: 0 },
  { id: "retry", label: "v2 + repair + retry", prompt: "json-v2", strategy: "repair", retries: 2 },
  // The schema moves out of the prompt and into the decoder: fewer input tokens.
  {
    id: "constrained",
    label: "Constrained (prompt v1)",
    prompt: "json-v1",
    strategy: "constrained",
    retries: 0,
  },
] as const;
export type Strategy = (typeof STRATEGIES)[number]["id"];
