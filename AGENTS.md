# AGENTS.md

Instructions for AI coding agents working on this repository (Claude Code, Codex, Cursor, Gemini, Copilot, and others).

## Project

The **Creator Workbench**: a browser-only app that takes a creator's brief (typed or spoken), drafts a short video script, checks the draft against sources, and asks a person to approve it. Everything runs in the browser, on local models, with no API keys.

It's the app built in a free AI engineering course for experienced TypeScript developers. Branches and tags are course checkpoints (see the README), so keep the code small enough to read and reuse as the starting point for another project.

## Stack

- **Node 24 LTS**, pinned in `.nvmrc` (run `nvm use`). Not Node 25: it isn't LTS and no longer ships Corepack.
- **TypeScript 7** in strict mode
- **React Router 8** in SPA mode: `ssr: false`, with static prerendering where useful
- **pnpm** workspaces with **Turborepo**: apps in `apps/` (the app is `apps/web`), shared packages in `packages/`
- **Tailwind CSS 4 + shadcn/ui**: shared components live in the `ui` package (`packages/ui`). Add shadcn components there, not inside individual apps.
- **Hugging Face Transformers.js** (`@huggingface/transformers`) for in-browser inference: text, embeddings, and speech-to-text, on WebGPU (WASM for reference only)
- **PGlite** (`@electric-sql/pglite`), the browser build, for local Postgres storage (IndexedDB-backed), with pgvector from `@electric-sql/pglite-pgvector`
- **Drizzle ORM v1 RC** (`drizzle-orm` + `drizzle-kit`) for schema, queries, and migrations on top of PGlite. Install with the `@rc` tag, because npm's `latest` tag still points to 0.x. Don't mix in 0.x APIs or docs.
- **AI SDK 7** (`ai`, `@ai-sdk/react`) for the agent loop, tool approval, and chat UI, from Module 07 on. It runs in the browser against the local model. Don't point it at a hosted model.
- **Zod 4** for validating model output, tool inputs, and data at boundaries
- **Vitest** for unit tests, **Playwright** for end-to-end tests
- **oxlint** for linting, **oxfmt** for formatting. Don't add ESLint or Prettier.

## Rules

- **Browser only.** Don't add server code, a backend, or SSR.
- **Runs locally and offline.** The app runs on the learner's own machine. After the first model download it must keep working with no network, so don't load scripts, fonts, or data from a CDN at runtime. Serve ONNX Runtime WASM files from the app.
- **Built for Chrome.** Target current Chrome. Other browsers are best effort.
- **No API keys or paid services.** Don't add code that needs secrets or cloud LLM APIs.
- **No Python.** Everything is TypeScript/JavaScript.
- **Hardware floor and model sizes.** The minimum machine is a GPU with 8 GB of VRAM, or Apple Silicon with 16 GB of unified memory (tier G1). Default to 0.6B–4B models. Every feature must work at G1. Larger tiers (7–8B, gpt-oss-20b) are opt-in and never required. WASM is for reference demos only. Keep prompts short and output formats simple, and validate structured output with Zod.
- **Models are chosen by evals.** Which model is recommended depends on the hardware tier and the task, and can change. Don't hard-code a "best" model outside the model registry.
- **Trace every model call, with token usage.** Every engine call is wrapped in a span from `packages/tracing`. The span records input, output, and reasoning tokens (counted with the model's tokenizer), plus TTFT, output and prefill tokens/sec, and % of the context window used. Eval results store tokens and speed next to scores. Cost estimates use the dated `data/model-prices.json` and are never fetched at runtime.
- **Lab pages stay working.** Each module has a lab page at `/labs/<nn>-<short-name>` with a Playwright smoke test. A later change must not break an earlier lab page. The finished app lives at `/workbench`.
- **This is teaching code.** Choose clarity over cleverness. Keep files small and easy to read, and add comments where a reader would otherwise get stuck.
- Use as few dependencies as possible. Don't add one without a clear reason.

## Architecture

- Packages: `config`, `ui`, `db`, `tracing`, `evals`, `core`, `browser` (scope `@workbench/*`).
- `core` is runtime-agnostic: code that could later run on a server. Its tsconfig has no DOM lib. It must not use `window`, `document`, `navigator`, `Worker`, or `indexedDB`, and must not import `@huggingface/transformers`. It uses subpath exports (`@workbench/core/agent`, `/engine`, `/structured`, `/tools`, `/rag`, `/memory`, `/router`, `/models`, `/ai-sdk`).
- `browser` holds browser-only code (`/capabilities`, `/worker`, `/inference`, `/speech`, `/agent`). It builds on `core` by implementing core interfaces or wrapping core functions. It never reaches into core internals.
- Dependency direction: `apps/web` → `browser` → `core` → `db`, `tracing`. `evals` → `tracing`, `db`. Packages never import from apps.
- Only `browser/inference` and `browser/speech` import `@huggingface/transformers`.
- Only `packages/db` imports PGlite and Drizzle drivers. Other code receives a `db` argument.
- Browser-only code runs in `clientLoader` or effects, never at module scope, because routes are prerendered at build time.

## Code conventions

- **Functional style.** No classes. Use pure functions, and factories (`createX(...)`) that return `readonly` objects of functions, with state in closures. Compose by wrapping functions, not by inheritance.
- Write state changes as pure reducers (state and event in, new state out), and test them with Vitest. Keep side effects in thin runners at the edges.
- Treat data as immutable (`readonly` properties and arrays).
- Expected failures return a `Result` union (`{ ok: true, value } | { ok: false, error }`). Throw only for bugs.
- **Types:** when data needs validation, the Zod schema is the source of truth. Name it `XSchema` and infer an interface: `export interface X extends z.infer<typeof XSchema> {}`. Prefer `interface` for object shapes. Use `type` only for unions, function signatures, and mapped or utility types.
- Validate every message that crosses the worker boundary with Zod.
- Add TSDoc comments to exported functions and types.

## Branches

- `main` is the release branch and `develop` is the integration branch. Don't commit to either directly.
- `module/*`, `lesson/*`, and `lab/*` branches and the `m<nn>-*` / `l<nn>-<mm>-*` tags are course checkpoints. Don't rebase or rewrite them; fix forward.
- Before merging, make sure lint, format check, typecheck, tests, and `pnpm build` pass.

## Commands

Run these from the repo root. Use Node 24 (`nvm use`) and pnpm 12 (`corepack enable pnpm`).

| Command                                                                           | What it does                                                                                                                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm install`                                                                    | Install every dependency the course uses. Lessons never add more.                                                                                |
| `pnpm run doctor`                                                                 | Check Node, pnpm, Chrome, and the dev server headers. Prints a fix for each problem. (`pnpm doctor` without `run` is pnpm's own built-in check.) |
| `pnpm dev`                                                                        | Start the app at http://localhost:5173 (fixed port: the model cache and the database belong to that origin).                                     |
| `pnpm build`                                                                      | Build the static app into `apps/web/build/client`, prerendering static routes.                                                                   |
| `pnpm typecheck`                                                                  | Run React Router typegen and TypeScript 7 across every package.                                                                                  |
| `pnpm lint` / `pnpm format:check` / `pnpm format`                                 | oxlint, and oxfmt in check or write mode.                                                                                                        |
| `pnpm test`                                                                       | Vitest in Node, for the whole repo.                                                                                                              |
| `pnpm e2e`                                                                        | Playwright smoke tests in installed Chrome, one per lab page.                                                                                    |
| `pnpm course:module`, `course:lesson`, `course:lab`, `course:tag`, `course:check` | Course branch and tag scripts (for course authors).                                                                                              |

## License

Apache-2.0.
