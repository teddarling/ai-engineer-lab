import { describe, expect, it } from "vitest";
import { diffWords } from "./diff.ts";

describe("diffWords", () => {
  it("marks words only in one draft", () => {
    expect(diffWords("three herbs love sun", "three hardy herbs love sun")).toEqual([
      { word: "three", kind: "same" },
      { word: "hardy", kind: "added" },
      { word: "herbs", kind: "same" },
      { word: "love", kind: "same" },
      { word: "sun", kind: "same" },
    ]);
  });

  it("identical drafts have no changes", () => {
    expect(diffWords("a b", "a  b").every((p) => p.kind === "same")).toBe(true);
  });
});
