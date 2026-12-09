# AGENTS.md

Instructions for AI coding agents working in this repository (Claude Code, Codex, Cursor, Gemini, Copilot, and others).

## Project

Step 1 of a free AI engineering course in TypeScript for experienced developers. Everything runs in the browser, on local models, with no API keys.

The course builds one app, the **Creator Workbench**. It takes a creator's brief (typed or spoken), drafts a script, checks the draft against sources, and asks a person to approve it. Each module adds one behavior to it. When the course ends, learners should be able to use the Creator Workbench as the starting point for their own project, so keep it small enough to read and reuse.

## Stack

- **Node 24 LTS**, pinned in `.nvmrc` (run `nvm use`). Not Node 25: it isn't LTS and no longer ships Corepack.
- **TypeScript 7** in strict mode
- **React Router 8** in SPA mode: `ssr: false`, with static prerendering where useful
- **pnpm** workspaces with **Turborepo**: apps in `apps/` (the course app is `apps/web`), shared packages in `packages/`
- **Tailwind CSS 4 + shadcn/ui**: shared components live in the `ui` package (`packages/ui`). Add shadcn components there, not inside individual apps.
- **Hugging Face Transformers.js** (`@huggingface/transformers`) for in-browser inference: text, embeddings, and speech-to-text, on WebGPU (WASM for reference only)
- **PGlite** (`@electric-sql/pglite`), the browser build, for local Postgres storage (IndexedDB-backed)
- **Drizzle ORM v1 RC** (`drizzle-orm` + `drizzle-kit`) for schema, queries, and migrations on top of PGlite. Install with the `@rc` tag, because npm's `latest` tag still points to 0.x. Don't mix in 0.x APIs or docs.
- **AI SDK 7** (`ai`, `@ai-sdk/react`) for the agent loop, tool approval, and chat UI, from Module 07 on. It runs in the browser against the local model. Don't point it at a hosted model.
- **Zod 4** for validating model output, tool inputs, and data at boundaries
- **Vitest** for unit tests, **Playwright** for end-to-end tests
- **oxlint** for linting, **oxfmt** for formatting. Don't add ESLint or Prettier.

## Rules

- **Browser only.** Don't add server code, a backend, or SSR.
- **Runs locally and offline.** Learners run the app on their own machine. After the first model download it must keep working with no network, so don't load scripts, fonts, or data from a CDN at runtime. Serve ONNX Runtime WASM files from the app.
- **Built for Chrome.** Target current Chrome. Other browsers are best effort.
- **No API keys or paid services.** Don't add code that needs secrets or cloud LLM APIs.
- **No Python.** Everything is TypeScript/JavaScript.
- **Hardware floor and model sizes.** The minimum learner machine is a GPU with 8 GB of VRAM, or Apple Silicon with 16 GB of unified memory (tier G1). Default to 0.6B–4B models. Every feature must work at G1. Larger tiers (7–8B, gpt-oss-20b) are opt-in and never required. WASM is for reference demos only. Keep prompts short and output formats simple, and validate structured output with Zod.
- **Trace every model call, with token usage.** Every engine call is wrapped in a span from `packages/tracing`. The span records input, output, and reasoning tokens (counted with the model's tokenizer), plus TTFT, output and prefill tokens/sec, and % of the context window used. Eval results store tokens and speed next to scores. Cost estimates use the dated `data/model-prices.json` and are never fetched at runtime.
- **This is teaching code.** Choose clarity over cleverness. Keep files small and easy to read, and add comments where a learner would otherwise get stuck.
- Use as few dependencies as possible. Don't add one without a clear reason.

## Architecture

- Packages: `config`, `ui`, `db`, `tracing`, `evals`, `core`, `browser` (scope `@workbench/*`).
- `core` is runtime-agnostic: code that could later run on a server. Its tsconfig has no DOM lib. It must not use `window`, `document`, `navigator`, `Worker`, or `indexedDB`, and must not import `@huggingface/transformers`. It uses subpath exports (`@workbench/core/agent`, `/engine`, `/structured`, `/tools`, `/rag`, `/memory`, `/router`, `/models`, `/ai-sdk`).
- `browser` holds browser-only code (`/capabilities`, `/worker`, `/inference`, `/speech`, `/agent`). It builds on `core` by implementing core interfaces or wrapping core functions. It never reaches into core internals.
- Dependency direction: `apps/web` → `browser` → `core` → `db`, `tracing`. `evals` → `tracing`, `db`. Packages never import from apps.
- Only `browser/inference` and `browser/speech` import `@huggingface/transformers`.
- Only `packages/db` imports PGlite and Drizzle drivers. Other code receives a `db` argument.

## Course structure

- The course has modules, and each module has lessons. Module 00 is setup: it installs every tool and dependency the course uses, so later lessons can focus on AI engineering.
- Each module has its own lab page at `/labs/<nn>-<short-name>` (for example, `/labs/03-json`). The finished app lives at `/workbench`. A later module must not break an earlier module's lab page. Each lab has a Playwright smoke test.
- A lesson starts from a prepared starting point. Plumbing that the lesson doesn't teach is already in place, so the lesson's diff shows only the idea being taught.
- **Boilerplate goes in prep commits:** Zod schemas, Drizzle tables and migrations, UI panels, and seed data are prebuilt, unless the schema is the lesson (for example, tool input schemas, or the `ScriptPlan` contract).
- Each module plan ends with an assessment table. Write its rows as Vitest cases when you build the module.
- When building a lesson, also write its video script (`../course/scripts/NN-MM.html`) from real output, record the `[agent]` shots it lists, and save stills plus code snapshots (PNG/JPEG) of the teaching diff with an `assets.json` manifest, for video and later blog posts. Production tooling and keys live in `../course/production/`, outside the repo, and never in it.

## Plan files

- The course plan lives outside the repo, in `../course/` next to this `training/` folder, as linked HTML pages: `index.html`, `guide/`, `modules/<nn>-<name>/` (`index.html` + `lab.html`), and `scripts/`. Build code from these pages.
- Keep the plan in step with the code. When you implement a lesson, module, lab, or spike, update its plan page in the same piece of work:
  - Set its status: `planned`, `in progress`, `built`, or `merged`. Include the branch, the start and end tags, and the date.
  - Record what was actually built where it differs from the plan (file paths, function names, APIs, model choices), and say why.
  - Replace "confirm in the spike" notes with what was found.
  - Update the assessment table to match the Vitest cases that exist.
  - Update `../course/index.html` (module map) and any guide page the change affects, such as architecture, model ladder, or the open questions spike table.
- Never leave the plan describing code that no longer exists.

## Code conventions

- **Functional style.** No classes. Use pure functions, and factories (`createX(...)`) that return `readonly` objects of functions, with state in closures. Compose by wrapping functions, not by inheritance.
- Write state changes as pure reducers (state and event in, new state out), and test them with Vitest. Keep side effects in thin runners at the edges.
- Treat data as immutable (`readonly` properties and arrays).
- Expected failures return a `Result` union (`{ ok: true, value } | { ok: false, error }`). Throw only for bugs.
- **Types:** when data needs validation, the Zod schema is the source of truth. Name it `XSchema` and infer an interface: `export interface X extends z.infer<typeof XSchema> {}`. Prefer `interface` for object shapes. Use `type` only for unions, function signatures, and mapped or utility types.
- Validate every message that crosses the worker boundary with Zod.
- Add TSDoc comments to exported functions and types.

## Git workflow

- `main` is the release branch. `develop` is the integration branch.
- Instead of feature branches, work happens in **course branches**. `<nn>` is the module number and `<mm>` is the lesson number within the module:
  - `module/<nn>-<short-name>` is the module's starting point (for example, `module/00-setup` or `module/01-first-model`)
  - `lesson/<nn>-<mm>-<short-name>` for a lesson inside a module (for example, `lesson/02-02-streaming`)
  - `lab/<nn>-<short-name>` for a module's lab, branched from the module's last lesson
  - `lab/<nn>-<short-name>-solution` for lab stretch solutions
- Tags mark starts and ends: `m<nn>-start`, `l<nn>-<mm>-start`, `l<nn>-<mm>-end`, `m<nn>-end`. Create them with the course scripts, not by hand.
- Lesson commits use `prep(nn-mm): …` for plumbing and `lesson(nn-mm): …` for the taught change.
- Create course branches from `develop` and merge them back into `develop`. Never commit or push directly to `main` or `develop`.
- Keep course branches after merging. Learners check them out to see the code at that point in the course. Never rebase a published course branch; fix forward.
- Each branch should contain only what its lesson or module teaches, so the diff can be used as a lesson.
- Before merging, make sure lint, format check, typecheck, tests, and `pnpm build` pass.

## License

Apache-2.0.

## Commands

> To be added once the project is scaffolded (install, dev, build, typecheck, lint, format, test, e2e, doctor).
