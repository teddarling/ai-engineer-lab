import { describe, expect, it } from "vitest";
import { createQueue } from "./queue.ts";

describe("createQueue", () => {
  it("yields values pushed before and after reading starts, then ends", async () => {
    const queue = createQueue<number>();
    queue.push(1);
    setTimeout(() => {
      queue.push(2);
      queue.end();
    }, 5);
    const seen: number[] = [];
    for await (const value of queue) seen.push(value);
    expect(seen).toEqual([1, 2]);
  });
});
