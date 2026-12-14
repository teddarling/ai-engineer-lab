import type { ChatMessage } from "@workbench/core/engine";

/**
 * The draft prompt. Prompts live in code, are versioned, and the version goes on every
 * trace (workbench.prompt_version), so a change in output can be traced to a change in
 * the prompt. Bump the version whenever the text changes.
 */
export const PROMPT_VERSION = "draft-v1";

/** One role, one task, one format. Small models follow short prompts better. */
export const DRAFT_SYSTEM_PROMPT =
  "You write short video scripts for creators. Start with a one-line hook, then the script, then one call to action. Plain text, under 150 words.";

/** The long version, for comparing in the lab. Same intent, many more tokens. */
export const LONG_SYSTEM_PROMPT = [
  "You are an expert social media scriptwriter with years of experience.",
  "You help content creators of every size, from hobbyists to small businesses.",
  "Your job is to turn a creator's brief into a script for a short video.",
  "Always think about who the audience is and what they care about.",
  "The first line must be a hook that makes people stop scrolling.",
  "Keep sentences short, because they will be spoken out loud.",
  "Use simple, friendly words, unless the brief asks for another tone.",
  "Do not use hashtags unless the brief asks for them.",
  "Do not include camera directions unless they help the creator.",
  "Do not invent facts, prices, dates, or statistics.",
  "If the brief is vague, choose one clear angle and stick to it.",
  "Match the length the brief asks for; if it doesn't say, aim for 60 seconds.",
  "A 60-second video is about 150 spoken words.",
  "Structure: hook, then the main points, then a call to action.",
  "The call to action should be one sentence.",
  "Avoid repeating the same idea twice.",
  "Avoid filler phrases like 'in today's video'.",
  "Write in plain text, without markdown headings.",
  "Never mention that you are an AI.",
  "Return only the script.",
].join("\n");

/** The messages for drafting a script from a brief. */
export const buildDraftMessages = (
  brief: string,
  system: string = DRAFT_SYSTEM_PROMPT,
): readonly ChatMessage[] => [
  { role: "system", content: system },
  { role: "user", content: brief.trim() },
];

/** The JSON prompt's version, on every trace like the draft prompt's. */
export const JSON_PROMPT_VERSION = "json-v1";

/** Prompt v1: just ask. Module 03 starts here to see how small models fail. */
export const JSON_PROMPT_V1 = "Reply with JSON with keys title, hook, beats, cta.";

/** The messages for asking for a script plan as JSON. */
export const buildJsonMessages = (brief: string): readonly ChatMessage[] => [
  { role: "system", content: JSON_PROMPT_V1 },
  { role: "user", content: brief.trim() },
];
