import type { TextEngine } from "@workbench/core/engine";
import type { ModelEntry } from "@workbench/core/models";
import { describe, expect, it } from "vitest";
import { createModelSwitcher } from "./switch.ts";

const model = (id: string) => ({ id, label: id }) as ModelEntry;
const choice = { device: "webgpu", dtype: "q4f16" } as const;

describe("createModelSwitcher", () => {
  it("disposes the old engine before creating the next, so one stays alive", async () => {
    const log: string[] = [];
    const live = new Set<string>();
    const switcher = createModelSwitcher((m) => {
      log.push(`create ${m.id}`);
      live.add(m.id);
      return {
        id: m.id,
        dispose: async () => {
          log.push(`dispose ${m.id}`);
          live.delete(m.id);
        },
      } as unknown as TextEngine;
    });
    await switcher.switchTo(model("a"), choice);
    await switcher.switchTo(model("b"), choice);
    await switcher.switchTo(model("b"), choice); // same model: no reload
    expect(log).toEqual(["create a", "dispose a", "create b"]);
    expect([...live]).toEqual(["b"]);
    await switcher.dispose();
    expect(live.size).toBe(0);
  });

  it("two switches in the same instant still leave one alive: the last one asked for", async () => {
    const live = new Set<string>();
    const switcher = createModelSwitcher((m) => {
      live.add(m.id);
      const dispose = async () => {
        await new Promise((done) => setTimeout(done, 5));
        live.delete(m.id);
      };
      return { id: m.id, dispose } as unknown as TextEngine;
    });
    await switcher.switchTo(model("a"), choice);
    await Promise.all([
      switcher.switchTo(model("b"), choice),
      switcher.switchTo(model("c"), choice),
    ]);
    expect([...live]).toEqual(["c"]);
  });

  it("a failed dispose doesn't block the switches after it", async () => {
    const switcher = createModelSwitcher(
      (m) =>
        ({
          id: m.id,
          dispose: async () => {
            if (m.id === "a") throw new Error("device lost");
          },
        }) as unknown as TextEngine,
    );
    await switcher.switchTo(model("a"), choice);
    await expect(switcher.switchTo(model("b"), choice)).rejects.toThrow("device lost");
    expect((await switcher.switchTo(model("c"), choice)).id).toBe("c");
  });
});
