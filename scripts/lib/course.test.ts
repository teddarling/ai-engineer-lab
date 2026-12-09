import { describe, expect, it } from "vitest";
import {
  labParent,
  lessonParent,
  lessonTags,
  parseLessonId,
  parseLog,
  parseShortName,
} from "./course.ts";

const branches = [
  "develop",
  "main",
  "module/00-setup",
  "lesson/00-01-run-it",
  "lesson/00-02-spa",
  "module/01-first-model",
];

describe("parseLessonId", () => {
  it("accepts nn-mm", () => {
    expect(parseLessonId("00-02")).toEqual({ ok: true, value: { module: "00", lesson: "02" } });
  });
  it("rejects other shapes", () => {
    expect(parseLessonId("0-2").ok).toBe(false);
    expect(parseLessonId("00-02-x").ok).toBe(false);
  });
});

describe("parseShortName", () => {
  it("wants kebab-case", () => {
    expect(parseShortName("first-model").ok).toBe(true);
    expect(parseShortName("First Model").ok).toBe(false);
  });
});

describe("lessonParent", () => {
  it("starts lesson 01 from the module branch", () => {
    expect(lessonParent(branches, { module: "00", lesson: "01" })).toEqual({
      ok: true,
      value: "module/00-setup",
    });
  });
  it("starts later lessons from the previous lesson", () => {
    expect(lessonParent(branches, { module: "00", lesson: "03" })).toEqual({
      ok: true,
      value: "lesson/00-02-spa",
    });
  });
  it("fails when the previous lesson is missing", () => {
    expect(lessonParent(branches, { module: "01", lesson: "02" }).ok).toBe(false);
  });
});

describe("labParent", () => {
  it("uses the module's last lesson", () => {
    expect(labParent(branches, "00")).toEqual({ ok: true, value: "lesson/00-02-spa" });
  });
});

describe("lessonTags", () => {
  const log = parseLog(
    [
      "c3\tlesson(00-02): Course mode",
      "c2\tprep(00-02): Lab route shell",
      "c1\tprep(00-02): Header",
      "c0\tlesson(00-01): Doctor",
    ].join("\n"),
  );
  it("tags the newest prep commit and the tip", () => {
    expect(lessonTags(log, { module: "00", lesson: "02" })).toEqual({
      ok: true,
      value: { start: { name: "l00-02-start", sha: "c2" }, end: { name: "l00-02-end", sha: "c3" } },
    });
  });
  it("fails without a prep commit", () => {
    expect(lessonTags(log, { module: "00", lesson: "03" }).ok).toBe(false);
  });
  it("fails when the tip isn't a lesson commit", () => {
    expect(lessonTags(log.slice(1), { module: "00", lesson: "02" }).ok).toBe(false);
  });
});
