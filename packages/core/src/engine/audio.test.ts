import { describe, expect, it } from "vitest";
import { toMono16k, trimSilence } from "./audio.ts";

describe("toMono16k", () => {
  // Assessment 02.11
  it("turns 1 s of 48 kHz stereo into 16,000 mono samples", () => {
    const left = new Float32Array(48_000).fill(0.5);
    const right = new Float32Array(48_000).fill(-0.1);
    const out = toMono16k([left, right], 48_000);
    expect(out.length).toBe(16_000);
    expect(out[100]).toBeCloseTo(0.2); // the average of the two channels
  });

  it("handles 44.1 kHz, and leaves 16 kHz mono alone", () => {
    expect(toMono16k([new Float32Array(44_100)], 44_100).length).toBe(16_000);
    const mono = new Float32Array([0.1, 0.2]);
    expect(toMono16k([mono], 16_000)).toEqual(mono);
  });

  it("keeps a slow ramp a ramp (no aliasing jumps)", () => {
    const ramp = Float32Array.from({ length: 4800 }, (_, i) => i / 4800);
    const out = toMono16k([ramp], 48_000);
    expect(out.length).toBe(1600);
    expect(out[800]).toBeCloseTo(0.5, 2);
  });
});

describe("trimSilence", () => {
  it("cuts quiet ends but keeps a little padding", () => {
    const audio = new Float32Array(16_000 * 3);
    audio.fill(0.3, 16_000, 32_000); // 1 s of sound in the middle
    const out = trimSilence(audio, { padMs: 100 });
    expect(out.length).toBe(16_000 + 2 * 1600);
  });

  it("returns empty audio for silence", () => {
    expect(trimSilence(new Float32Array(1000)).length).toBe(0);
  });
});
