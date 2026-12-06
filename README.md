# AI Engineer Lab

**Learn AI engineering in TypeScript, right in your browser.**

This repo is Step 1 of a free course on AI engineering. You start with a small model running in a browser tab and finish by building multi-agent apps. You don't need Python, API keys, or a GPU server.

## Why this course?

- **You don't need Python.** You can build AI apps in TypeScript, with the language and tools web developers already use.
- **You don't need API keys.** Small models run in the browser on your own machine, with no accounts, billing, or keys to manage.
- **Small models are a good place to learn.** Models with 1B to 3B parameters are fast to download and run on ordinary hardware. They also make it obvious when a prompt or design isn't working.
- **Everything runs in the browser.** You use the same setup from your first prompt to your first multi-agent system.

## What you'll build

1. Run a small language model in the browser.
2. Prompt it, stream its responses, and handle its output.
3. Add tools, memory, and structured output.
4. Build agents.
5. Make several agents work together.

## Tech stack

- **TypeScript**
- **React Router 8** in SPA mode (no SSR), with static prerendering for some routes where it helps
- **In-browser models** with 1B to 3B parameters

## Getting started

> Setup instructions will be added as the project is scaffolded.

## Working with AI coding assistants

The repo includes an [`AGENTS.md`](./AGENTS.md) file with shared instructions for AI coding tools such as Codex, Cursor, Gemini, and Copilot. Claude Code reads [`CLAUDE.md`](./CLAUDE.md), which loads `AGENTS.md`, so every tool follows the same instructions.

## Where this leads

This free course covers everything you can do in the browser. A paid advanced course, coming later, moves to a local setup: running larger models, running servers, and using frameworks like [Mastra](https://mastra.ai). A link will be added here when it's available.

## License

TBD
