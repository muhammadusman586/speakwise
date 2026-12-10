import { describe, expect, it } from "vitest";
import { TranscriptUploader, WordBuffer, attachWords, toSegment } from "../src/transcript.js";

const START = 1_000_000; // call start, epoch ms

describe("toSegment", () => {
  it("uses recorded speaking times, relative to the call start", () => {
    const s = toSegment({ role: "user", text: " I led the migration. ", startedSpeakingAt: 1010, stoppedSpeakingAt: 1013.5, createdAt: 1_014_000 }, START);
    expect(s).toEqual({ speaker: "user", text: "I led the migration.", start: 10, end: 13.5 });
  });

  it("maps the assistant to the agent speaker and estimates a missing start", () => {
    const s = toSegment({ role: "assistant", text: "Tell me about yourself please", createdAt: 1_020_000 }, START);
    expect(s?.speaker).toBe("agent");
    expect(s?.end).toBe(20);
    expect(s?.start).toBe(18); // 5 words at 2.5 words/sec = 2s
  });

  it("skips system messages and empty text", () => {
    expect(toSegment({ role: "system", text: "x", createdAt: START }, START)).toBeNull();
    expect(toSegment({ role: "user", text: "   ", createdAt: START }, START)).toBeNull();
  });

  it("never returns negative or reversed times", () => {
    const s = toSegment({ role: "user", text: "hi", startedSpeakingAt: 990, stoppedSpeakingAt: 985, createdAt: START }, START)!;
    expect(s.start).toBe(0);
    expect(s.end).toBe(0);
  });
});

describe("TranscriptUploader", () => {
  it("sends in order and keeps going after a failure", async () => {
    const seen: string[] = [];
    const errors: unknown[] = [];
    const up = new TranscriptUploader(async ([seg]) => {
      if (seg!.text === "bad") throw new Error("boom");
      await new Promise((r) => setTimeout(r, seg!.text === "a" ? 20 : 0));
      seen.push(seg!.text);
    }, (e) => errors.push(e));
    for (const t of ["a", "bad", "b"]) up.push({ speaker: "user", text: t, start: 0, end: 1 });
    await up.flush();
    expect(seen).toEqual(["a", "b"]);
    expect(up.sent).toBe(2);
    expect(up.failed).toBe(1);
    expect(errors).toHaveLength(1);
  });
});

describe("word timings", () => {
  it("moves words onto the segment's timeline and keeps their gaps and confidence", () => {
    const buf = new WordBuffer();
    buf.add([
      { text: "I", startTime: 100.0, endTime: 100.2, confidence: 0.99 },
      { text: "graduated", startTime: 100.3, endTime: 100.9, confidence: 0.41 },
    ]);
    buf.add([{ text: " ", startTime: 101, endTime: 101 }]);
    const seg = attachWords({ speaker: "user", text: "I graduated", start: 5, end: 6 }, buf.take());
    expect(seg.words).toEqual([
      { word: "I", start: 5, end: 5.2, confidence: 0.99 },
      { word: "graduated", start: 5.3, end: 5.9, confidence: 0.41 },
    ]);
    expect(buf.take()).toEqual([]);
  });

  it("leaves the segment alone when there are no timed words", () => {
    const seg = { speaker: "user" as const, text: "hi", start: 1, end: 2 };
    expect(attachWords(seg, [{ text: "hi" }])).toBe(seg);
  });
});
