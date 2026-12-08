# AGENTS.md

Instructions for AI coding agents working in this repository (Claude Code, Codex, Cursor, Gemini, Copilot, and others).

## Project

Step 1 of a free AI engineering course in TypeScript. Everything runs in the browser, using small (1B to 3B) models and no API keys.

The course builds one app, the **Creator Workbench**. It takes a creator's brief, drafts a script, checks the draft against sources, and asks a person to approve it. Each module adds one behavior to it. When the course ends, learners should be able to use the Creator Workbench as the starting point for their own project, so keep it small enough to read and reuse.

## Stack

- **TypeScript 7** in strict mode
- **React Router 8** in SPA mode: `ssr: false`, with static prerendering where useful
- **pnpm** workspaces with **Turborepo**: apps in `apps/` (the course app is `apps/web`), shared packages in `packages/`
- **Tailwind CSS 4 + shadcn/ui**: shared components live in the `ui` package (`packages/ui`). Add shadcn components there, not inside individual apps.
- **Hugging Face Transformers.js** (`@huggingface/transformers`) for in-browser inference (WebGPU, falling back to WASM)
- **PGlite** (`@electric-sql/pglite`), the browser build, for local Postgres storage (IndexedDB-backed)
- **Drizzle ORM v1 RC** (`drizzle-orm` + `drizzle-kit`) for schema, queries, and migrations on top of PGlite. Install with the `@rc` tag, because npm's `latest` tag still points to 0.x. Don't mix in 0.x APIs or docs.
- **AI SDK 7** (`ai`, `@ai-sdk/react`) for the agent loop, tool approval, and chat UI, from Module 07 on. It runs in the browser against the local model. Don't point it at a hosted model.
- **Zod 4** for validating model output, tool inputs, and data at boundaries
- **Vitest** for unit tests, **Playwright** for end-to-end tests
- **oxlint** for linting, **oxfmt** for formatting. Don't add ESLint or Prettier.

## Rules

- **Browser only.** Don't add server code, a backend, or SSR.
- **Runs locally and offline.** Learners run the app on their own machine. After the first model download it must keep working with no network, so don't load scripts, fonts, or data from a CDN at runtime.
- **No API keys or paid services.** Don't add code that needs secrets or cloud LLM APIs.
- **No Python.** Everything is TypeScript/JavaScript.
- **Small models.** Assume models with 1B to 3B parameters. Keep prompts short and output formats simple, and validate structured output with Zod.
- **This is teaching code.** Choose clarity over cleverness. Keep files small and easy to read, and add comments where a learner would otherwise get stuck.
- Use as few dependencies as possible. Don't add one without a clear reason.

## Course structure

- The course has modules, and each module has lessons. Module 00 is setup: it installs every tool and dependency the course uses, so later lessons can focus on AI engineering.
- Each module has its own lab page at `/labs/<nn>-<short-name>` (for example, `/labs/03-json`). The finished app lives at `/workbench`. A later module must not break an earlier module's lab page.
- A lesson starts from a prepared starting point. Plumbing that the lesson doesn't teach is already in place, so the lesson's diff shows only the idea being taught.
- Each module plan ends with an assessment table. Write its rows as Vitest cases when you build the module.

## Code conventions

- Write state changes as pure functions (state and event in, new state out), and test them with Vitest.
- Validate every message that crosses the worker boundary with Zod.
- Add TSDoc comments to exported functions and types.

## Git workflow

- `main` is the release branch. `develop` is the integration branch.
- Instead of feature branches, work happens in **course branches**. Each one matches a module or lesson of the course:
  - `module/<nn>-<short-name>` for a whole module (for example, `module/00-setup` or `module/01-first-model`)
  - `lesson/<nn>-<nn>-<short-name>` for a lesson inside a module (for example, `lesson/02-02-streaming`)
- Create course branches from `develop` and merge them back into `develop`. Never commit or push directly to `main` or `develop`.
- Keep course branches after merging. Learners check them out to see the code at that point in the course.
- Each branch should contain only what its lesson or module teaches, so the diff can be used as a lesson.
- Before merging, make sure lint, format check, typecheck, and tests pass.

## Commands

> To be added once the project is scaffolded (install, dev, build, typecheck, lint, format, test, e2e).
