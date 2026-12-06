# AGENTS.md

Instructions for AI coding agents working in this repository (Claude Code, Codex, Cursor, Gemini, Copilot, and others).

## Project

Step 1 of a free AI engineering course in TypeScript. Everything runs in the browser, using small (1B to 3B) models and no API keys.

## Stack

- **TypeScript 7** in strict mode
- **React Router 8** in SPA mode: `ssr: false`, with static prerendering where useful
- **Turborepo** monorepo: apps in `apps/`, shared packages in `packages/`
- **Tailwind CSS 4 + shadcn/ui**: shared components live in the `ui` package (`packages/ui`). Add shadcn components there, not inside individual apps.
- **Hugging Face Transformers.js** (`@huggingface/transformers`) for in-browser inference (WebGPU, falling back to WASM)
- **PGlite** (`@electric-sql/pglite`), the browser build, for local Postgres storage (IndexedDB-backed)
- **Drizzle ORM v1 RC** (`drizzle-orm` + `drizzle-kit`) for schema, queries, and migrations on top of PGlite. Install with the `@rc` tag, because npm's `latest` tag still points to 0.x. Don't mix in 0.x APIs or docs.
- **Zod 4** for validating model output, tool inputs, and data at boundaries
- **Vitest** for unit tests, **Playwright** for end-to-end tests
- **oxlint** for linting, **oxfmt** for formatting. Don't add ESLint or Prettier.

## Rules

- **Browser only.** Don't add server code, a backend, or SSR.
- **No API keys or paid services.** Don't add code that needs secrets or cloud LLM APIs.
- **No Python.** Everything is TypeScript/JavaScript.
- **Small models.** Assume models with 1B to 3B parameters. Keep prompts short and output formats simple, and validate structured output with Zod.
- **This is teaching code.** Choose clarity over cleverness. Keep files small and easy to read, and add comments where a learner would otherwise get stuck.
- Use as few dependencies as possible. Don't add one without a clear reason.

## Git workflow

- `main` is the release branch. `develop` is the integration branch.
- Instead of feature branches, work happens in **course branches**. Each one matches a module or chapter of the course:
  - `module/<nn>-<short-name>` for a whole module (for example, `module/01-first-model`)
  - `chapter/<nn>-<nn>-<short-name>` for a chapter inside a module (for example, `chapter/01-02-streaming`)
- Create course branches from `develop` and merge them back into `develop`. Never commit or push directly to `main` or `develop`.
- Keep course branches after merging. Learners check them out to see the code at that point in the course.
- Each branch should contain only what its chapter or module teaches, so the diff can be used as a lesson.
- Before merging, make sure lint, format check, typecheck, and tests pass.

## Commands

> To be added once the project is scaffolded (install, dev, build, typecheck, lint, format, test, e2e).
