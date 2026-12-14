import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("setup", "routes/setup.tsx"),
  route("workbench", "routes/workbench.tsx"),
  route("evals", "routes/evals.tsx"),
  route("evals/compare", "routes/evals.compare.tsx"),
  route("evals/:runId", "routes/evals.$runId.tsx"),
  route("traces", "routes/traces.tsx"),
  route("traces/:id", "routes/traces.$id.tsx"),
  route("labs/00-setup", "routes/labs.00-setup.tsx"),
  route("labs/01-first-model", "routes/labs.01-first-model.tsx"),
  route("labs/02-prompts-streaming", "routes/labs.02-prompts-streaming.tsx"),
  route("labs/03-json", "routes/labs.03-json.tsx"),
  route("labs/04-model-ladder", "routes/labs.04-model-ladder.tsx"),
] satisfies RouteConfig;
