import type { z } from "zod";

/** ["beats", 2, "seconds"] → "beats[2].seconds". */
const formatPath = (path: readonly PropertyKey[]): string =>
  path.reduce<string>(
    (s, key) =>
      typeof key === "number" ? `${s}[${key}]` : s ? `${s}.${String(key)}` : String(key),
    "",
  ) || "(the whole reply)";

/**
 * Turns Zod's issues into a short message for the model's retry: one line per issue,
 * with where it is. Small models fix "beats[2].seconds: expected int" far better than
 * "your JSON is invalid".
 */
export const formatZodIssues = (error: z.ZodError): string =>
  error.issues.map((issue) => `- ${formatPath(issue.path)}: ${issue.message}`).join("\n");
