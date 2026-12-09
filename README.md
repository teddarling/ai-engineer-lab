# AI Engineer Lab

**Learn AI engineering in TypeScript, right in your browser.**

This repo is Step 1 of a free course on AI engineering for experienced TypeScript developers. You start with a small model running in a browser tab and finish by building multi-agent apps. You don't need Python, API keys, or a GPU server.

## Why this course?

- **You don't need Python.** You can build AI apps in TypeScript, with the language and tools web developers already use.
- **You don't need API keys.** Small models run in the browser on your own machine, with no accounts, billing, or keys to manage.
- **Small models are a good place to learn.** Models from 0.6B to 4B parameters download fast, and they make it obvious when a prompt or design isn't working. If your machine can do more, the course climbs to larger models, up to gpt-oss-20b.
- **Everything runs in the browser.** You use the same setup from your first prompt to your first multi-agent system.

## What you need

- **Chrome.** The course is built and tested in Chrome. Other browsers may work, but aren't supported.
- **Node 24 LTS.** The repo pins it in `.nvmrc`, so `nvm use` picks the right version.
- **A GPU with 8 GB+ of VRAM, or Apple Silicon with 16 GB+ of unified memory.** WASM-only machines can run the reference demos, but not the course.

| Tier         | Machine                                  | What you can run                            |
| ------------ | ---------------------------------------- | ------------------------------------------- |
| G1 (minimum) | 8 GB VRAM, or 16 GB Apple unified memory | 0.6B to 4B models. Every lesson works here. |
| G2           | 12 to 16 GB VRAM, or 32 GB unified       | 7B to 8B models, several models at once     |
| G3           | 24 GB-class VRAM, or 48 GB+ unified      | gpt-oss-20b in the browser                  |

## What you'll build

You build one app across the whole course: the **Creator Workbench**. It takes a creator's brief (typed or spoken), drafts a short video script, checks the draft against brand notes, and asks a person to approve it.

1. Run a small language model in the browser.
2. Prompt it, stream its responses, and handle its output.
3. Add structured output, tools, retrieval, memory, and speech.
4. Build agents.
5. Make several agents work together.

When you finish, the Creator Workbench is yours. Use it as the starting point for your own project.

## Tech stack

| Area               | Tool                                                                                                                                          | Version    |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Language           | [TypeScript](https://www.typescriptlang.org)                                                                                                  | 7.0        |
| App framework      | [React Router](https://reactrouter.com) in SPA mode (no SSR), with static prerendering for some routes                                        | 8.5        |
| Monorepo           | [pnpm](https://pnpm.io) workspaces + [Turborepo](https://turborepo.com)                                                                       | 2.11       |
| UI                 | [Tailwind CSS](https://tailwindcss.com) + [shadcn/ui](https://ui.shadcn.com), in a shared `ui` package                                        | 4.3 / 4.24 |
| AI models          | [Hugging Face Transformers.js](https://huggingface.co/docs/transformers.js) running text, embedding, and speech-to-text models in the browser | 4.3        |
| Text-to-speech     | [kokoro-js](https://www.npmjs.com/package/kokoro-js) (Kokoro-82M)                                                                             | 1.2        |
| Agents and chat UI | [AI SDK](https://ai-sdk.dev), running in the browser against the local model                                                                  | 7.1        |
| Database           | [PGlite](https://pglite.dev), Postgres running in the browser                                                                                 | 0.6        |
| ORM                | [Drizzle ORM](https://orm.drizzle.team) + Drizzle Kit, on top of PGlite                                                                       | 1.0 RC     |
| Validation         | [Zod](https://zod.dev)                                                                                                                        | 4.6        |
| Unit tests         | [Vitest](https://vitest.dev)                                                                                                                  | 5.1        |
| E2E tests          | [Playwright](https://playwright.dev)                                                                                                          | 1.65       |
| Linting            | [oxlint](https://oxc.rs)                                                                                                                      | 1.97       |
| Formatting         | [oxfmt](https://oxc.rs)                                                                                                                       | 0.82       |

## Getting started

You run the course on your own machine. After the first model download, everything keeps working offline.

```sh
git clone https://github.com/teddarling/ai-engineer-lab.git
cd ai-engineer-lab
nvm use              # Node 24, from .nvmrc
corepack enable pnpm # pnpm 12, pinned in package.json
pnpm install
pnpm doctor          # checks Node, pnpm, Chrome, and the dev server headers
pnpm dev             # http://localhost:5173
```

Then open <http://localhost:5173/labs/00-setup> in Chrome.

On Windows, run `git config --global core.longpaths true` before you clone. pnpm creates deep folder paths.

## Working with AI coding assistants

The repo includes an [`AGENTS.md`](./AGENTS.md) file with shared instructions for AI coding tools such as Codex, Cursor, Gemini, and Copilot. [`CLAUDE.md`](./CLAUDE.md) just points Claude Code to `AGENTS.md`, so every tool follows the same instructions.

## Contributing

Each course module, lesson, and lab has its own branch (for example, `module/01-first-model`, `lesson/02-02-streaming`, or `lab/03-json`). Check out a branch to see the code at that point in the course. These branches are created from `develop` and merged back into it. `main` is for releases only. See [`AGENTS.md`](./AGENTS.md#git-workflow) for details.

## Where this leads

This course covers everything you can do in the browser. The AI code you write lives in a core package with no browser dependencies, and the database schema is plain Postgres. That means the same code can move to private, local servers, which matters for businesses where privacy and regulation rule out sending data to hosted models. Speech, routing, and small classifiers can stay on the user's device.

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0). You can use the code in commercial projects.
