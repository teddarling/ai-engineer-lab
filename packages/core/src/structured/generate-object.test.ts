import { createMemorySink, createTracer } from "@workbench/tracing";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { GenerateRequest } from "../engine/schemas.ts";
import type { TextEngine } from "../engine/text.ts";
import { generateObject } from "./generate-object.ts";

const Plan = z.object({ title: z.string(), seconds: z.number().int() });

/** An engine that replies with the given texts in order, 100 in / 10×n out tokens each. */
const fakeEngine = (replies: readonly string[]) => {
  const requests: GenerateRequest[] = [];
  const engine: TextEngine = {
    id: "fake",
    info: { modelId: "fake", family: "qwen3", device: "wasm", dtype: "q4", contextLength: 4096 },
    load: async () => ({ ok: true, value: { loadMs: 0 } }),
    generate: async (request) => {
      requests.push(request);
      const n = requests.length;
      return {
        ok: true,
        value: {
          text: replies[n - 1] ?? "",
          finishReason: "stop",
          usage: {
            inputTokens: 100,
            outputTokens: 10 * n,
            reasoningTokens: 0,
            totalTokens: 100 + 10 * n,
          },
          ttftMs: 1,
          durationMs: 2,
        },
      };
    },
    stream: async function* () {},
    dispose: async () => {},
  };
  return { engine, requests };
};

const setup = (replies: readonly string[]) => {
  const memory = createMemorySink();
  return { ...fakeEngine(replies), tracer: createTracer({ sinks: [memory.sink] }), memory };
};
const messages = [{ role: "user" as const, content: "Plan it." }];

describe("generateObject", () => {
  // Assessment 03.4
  it("retries at most 2 times, then returns ok: false with every attempt", async () => {
    const { engine, requests, tracer } = setup(["nope", "still nope", "nope again", "never sent"]);
    const result = await generateObject(engine, Plan, { messages, strategy: "repair", tracer });
    expect(result.ok).toBe(false);
    expect(result.attempts).toHaveLength(3);
    expect(requests).toHaveLength(3);
    expect(result.attempts.every((a) => a.problem)).toBe(true);
  });

  // Assessment 03.4b
  it("reports usage summed over every attempt when attempt 3 succeeds", async () => {
    const { engine, tracer } = setup([
      '{"title": "x"}',
      '{"title": "x", "seconds": 2.5}',
      '{"title": "x", "seconds": 3}',
    ]);
    const result = await generateObject(engine, Plan, { messages, strategy: "prompt", tracer });
    expect(result.ok && result.value).toEqual({ title: "x", seconds: 3 });
    expect(result.usage).toEqual({
      inputTokens: 300,
      outputTokens: 60,
      reasoningTokens: 0,
      totalTokens: 360,
    });
  });

  it("sends the bad reply and the Zod issues back on a retry", async () => {
    const { engine, requests, tracer } = setup(['{"title": "x"}', '{"title": "x", "seconds": 3}']);
    await generateObject(engine, Plan, { messages, strategy: "prompt", tracer });
    const retry = requests[1]?.messages ?? [];
    expect(retry.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(retry[2]?.content).toMatch(/- seconds: /);
  });

  it("repair fixes a trailing comma with no extra model call; prompt alone can't", async () => {
    const reply = ['```json\n{"title": "x", "seconds": 3,}\n```'];
    const repaired = await generateObject(fakeEngine(reply).engine, Plan, {
      messages,
      strategy: "repair",
      maxRetries: 0,
      tracer: createTracer({ sinks: [] }),
    });
    expect(repaired.ok).toBe(true);
    expect(repaired.attempts[0]?.repaired).toBe(true);
    const plain = await generateObject(fakeEngine(reply).engine, Plan, {
      messages,
      strategy: "prompt",
      maxRetries: 0,
      tracer: createTracer({ sinks: [] }),
    });
    expect(plain.ok).toBe(false);
  });

  it("traces one generateObject span with an attempt span per call, and totals on the parent", async () => {
    const { engine, tracer, memory } = setup(['{"title": "x"}', '{"title": "x", "seconds": 3}']);
    await generateObject(engine, Plan, { messages, strategy: "prompt", tracer });
    await tracer.flush();
    const spans = memory.spans();
    const parent = spans.find((s) => s.name === "generateObject");
    expect(spans.filter((s) => s.name === "attempt" && s.parentId === parent?.spanId)).toHaveLength(
      2,
    );
    expect(parent?.attrs["workbench.attempts"]).toBe(2);
    expect(parent?.attrs["gen_ai.usage.output_tokens"]).toBe(30);
  });
});

describe("generateObject with strategy: constrained", () => {
  it("sends the schema as a compact-whitespace constraint, and still validates", async () => {
    const { engine, requests, tracer } = setup(['{"title": "x", "seconds": 3}']);
    const result = await generateObject(engine, Plan, {
      messages,
      strategy: "constrained",
      tracer,
    });
    expect(result.ok).toBe(true);
    const constraint = requests[0]?.constraint;
    expect(constraint?.type).toBe("json_schema");
    if (constraint?.type !== "json_schema") return;
    expect(constraint.schema["x-guidance"]).toMatchObject({ whitespace_flexible: false });
    expect(constraint.schema.$schema).toBeUndefined();
  });

  it("refuses a schema with a pattern before calling the model", async () => {
    const { engine, requests, tracer } = setup([]);
    const withPattern = z.object({ duration: z.string().regex(/^\d:\d{2}$/) });
    const result = await generateObject(engine, withPattern, {
      messages,
      strategy: "constrained",
      tracer,
    });
    expect(result).toMatchObject({ ok: false, error: { code: "unconstrainable" } });
    expect(requests).toHaveLength(0);
  });
});

describe("generateObject with a thinking model", () => {
  it("says it ran out of budget while thinking, and doesn't retry", async () => {
    let calls = 0;
    const engine = {
      ...fakeEngine([]).engine,
      generate: async () => {
        calls++;
        return {
          ok: true as const,
          value: {
            text: "",
            reasoning: "Okay, let's tackle this…",
            finishReason: "length" as const,
            usage: {
              inputTokens: 190,
              outputTokens: 2048,
              reasoningTokens: 2048,
              totalTokens: 2238,
            },
            ttftMs: 1,
            durationMs: 2,
          },
        };
      },
    };
    const result = await generateObject(engine, Plan, {
      messages,
      strategy: "prompt",
      maxRetries: 2,
      tracer: createTracer({ sinks: [] }),
    });
    expect(result.ok).toBe(false);
    expect(calls).toBe(1);
    expect(result.attempts[0]?.problem).toBe(
      "Ran out of budget while thinking (2048 reasoning tokens): no answer yet.",
    );
  });
});
