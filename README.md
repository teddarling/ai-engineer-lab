# AI Engineer Lab

**Learn AI engineering in TypeScript, right in your browser.**

This repo is Step 1 of a free course on AI engineering. You start with a small model running in a browser tab and finish by building multi-agent apps. You don't need Python, API keys, or a GPU server.

## Why this course?

- **You don't need Python.** You can build AI apps in TypeScript, with the language and tools web developers already use.
- **You don't need API keys.** Small models run in the browser on your own machine, with no accounts, billing, or keys to manage.
- **Small models are a good place to learn.** Models with 1B to 3B parameters are fast to download and run on ordinary hardware. They also make it obvious when a prompt or design isn't working.
- **Everything runs in the browser.** You use the same setup from your first prompt to your first multi-agent system.

## What you'll build

You build one app across the whole course: the **Creator Workbench**. It takes a creator's brief, drafts a short video script, checks the draft against brand notes, and asks a person to approve it.

1. Run a small language model in the browser.
2. Prompt it, stream its responses, and handle its output.
3. Add tools, memory, and structured output.
4. Build agents.
5. Make several agents work together.

When you finish, the Creator Workbench is yours. Use it as the starting point for your own project.

## Tech stack

| Area | Tool | Version |
| --- | --- | --- |
| Language | [TypeScript](https://www.typescriptlang.org) | 7.0 |
| App framework | [React Router](https://reactrouter.com) in SPA mode (no SSR), with static prerendering for some routes | 8.5 |
| Monorepo | [pnpm](https://pnpm.io) workspaces + [Turborepo](https://turborepo.com) | 2.11 |
| UI | [Tailwind CSS](https://tailwindcss.com) + [shadcn/ui](https://ui.shadcn.com), in a shared `ui` package | 4.3 / 4.24 |
| AI models | [Hugging Face Transformers.js](https://huggingface.co/docs/transformers.js) running 1B to 3B models in the browser | 4.3 |
| Agents and chat UI | [AI SDK](https://ai-sdk.dev), running in the browser against the local model | 7.1 |
| Database | [PGlite](https://pglite.dev), Postgres running in the browser | 0.6 |
| ORM | [Drizzle ORM](https://orm.drizzle.team) + Drizzle Kit, on top of PGlite | 1.0 RC |
| Validation | [Zod](https://zod.dev) | 4.6 |
| Unit tests | [Vitest](https://vitest.dev) | 5.1 |
| E2E tests | [Playwright](https://playwright.dev) | 1.65 |
| Linting | [oxlint](https://oxc.rs) | 1.96 |
| Formatting | [oxfmt](https://oxc.rs) | 0.81 |

## Getting started

> Setup instructions will be added as the project is scaffolded.

You run the course on your own machine. After the first model download, everything keeps working offline.

## Working with AI coding assistants

The repo includes an [`AGENTS.md`](./AGENTS.md) file with shared instructions for AI coding tools such as Codex, Cursor, Gemini, and Copilot. [`CLAUDE.md`](./CLAUDE.md) just points Claude Code to `AGENTS.md`, so every tool follows the same instructions.

## Contributing

Each course module or lesson has its own branch (for example, `module/01-first-model` or `lesson/02-02-streaming`). Check out a branch to see the code at that point in the course. These branches are created from `develop` and merged back into it. `main` is for releases only. See [`AGENTS.md`](./AGENTS.md#git-workflow) for details.

## Where this leads

This free course covers everything you can do in the browser. A paid advanced course, coming later, moves from the browser tab to private tools on your own hardware: larger models served by tools such as Ollama, LM Studio, or vLLM, plus servers and frameworks like [Mastra](https://mastra.ai). It works with whatever machine you have. A link will be added here when it's available.

## License

TBD
