# AGENTS.md

Instructions for AI coding agents working in this repository (Claude Code, Codex, Cursor, Gemini, Copilot, and others).

## Project

Step 1 of a free AI engineering course in TypeScript. Everything runs in the browser, using small (1B to 3B) models and no API keys.

## Stack

- TypeScript (strict mode)
- React Router 8 in SPA mode: `ssr: false`, with static prerendering where useful
- In-browser model inference (WebGPU/WASM)

## Rules

- **Browser only.** Don't add server code, a backend, or SSR.
- **No API keys or paid services.** Don't add code that needs secrets or cloud LLM APIs.
- **No Python.** Everything is TypeScript/JavaScript.
- **Small models.** Assume models with 1B to 3B parameters. Keep prompts short and output formats simple.
- **This is teaching code.** Choose clarity over cleverness. Keep files small and easy to read, and add comments where a learner would otherwise get stuck.
- Use as few dependencies as possible. Don't add one without a clear reason.

## Commands

> To be added once the project is scaffolded (install, dev, build, typecheck, test).
