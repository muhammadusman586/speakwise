import { afterEach, describe, expect, it, vi } from "vitest";
import { TranscriptUploader, WordBuffer, attachWords, toSegment } from "../src/transcript.js";

const START = 1_000_000;

describe("toSegment", () => {
  it("uses recorded speaking times, relative to the call start", () => {
    const s = toSegment({ role: "user", text: " I led the migration. ", startedSpeakingAt: 1010, stoppedSpeakingAt: 1013.5, createdAt: 1_014_000 }, START);
    expect(s).toEqual({ speaker: "user", text: "I led the migration.", start: 10, end: 13.5 });
  });

  it("maps the assistant to the agent speaker and estimates a missing start", () => {
    const s = toSegment({ role: "assistant", text: "Tell me about yourself please", createdAt: 1_020_000 }, START);
    expect(s?.speaker).toBe("agent");
    expect(s?.end).toBe(20);
    expect(s?.start).toBe(18);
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
  afterEach(() => {
    vi.useRealTimers();
  });

  const turn = { speaker: "user" as const, text: "Yes.", start: 0, end: 1 };

  it("retries a dropped save before sending the next turn on a resumed call", async () => {
    vi.useFakeTimers();
    const seen: unknown[] = [];
    const up = new TranscriptUploader(
      async ([segment], expectedCount) => {
        seen.push([segment!.text, expectedCount, Date.now()]);
        if (seen.length === 1) throw new TypeError("fetch failed");
        return { transcriptSegments: expectedCount! + 1, appended: true };
      },
      vi.fn(),
      8,
    );
    const start = Date.now();
    up.push(turn);
    up.push({ ...turn, text: "Next" });
    await vi.runAllTimersAsync();
    await up.flush();
    expect(seen).toEqual([
      ["Yes.", 8, start],
      ["Yes.", 8, start + 200],
      ["Next", 9, start + 200],
    ]);
    expect(up.sent).toBe(2);
    expect(up.failed).toBe(0);
  });

  it("keeps the same position after a timeout following commit, even if another writer has moved on", async () => {
    vi.useFakeTimers();
    const send = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
      .mockResolvedValueOnce({ appended: false, transcriptSegments: 3 })
      .mockResolvedValueOnce({ appended: true, transcriptSegments: 4 });
    const up = new TranscriptUploader(send, vi.fn(), 1);
    up.push(turn);
    up.push(turn);
    await vi.runAllTimersAsync();
    await up.flush();
    expect(send.mock.calls.map(([, count]) => count)).toEqual([1, 1, 3]);
    expect(up.sent).toBe(2);
  });

  it("moves a fresh turn to the new count if another writer took its position", async () => {
    const send = vi.fn().mockResolvedValueOnce({ appended: false, transcriptSegments: 4 }).mockResolvedValueOnce({ appended: true, transcriptSegments: 5 });
    const up = new TranscriptUploader(send, vi.fn(), 3);
    up.push(turn);
    await up.flush();
    expect(send.mock.calls.map(([, count]) => count)).toEqual([3, 4]);
    expect(up.sent).toBe(1);
  });

  it("resolves a committed turn through a long outage before retrying the next identical turn", async () => {
    vi.useFakeTimers();
    const warn = vi.fn();
    const send = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("timeout after commit", "TimeoutError"))
      .mockRejectedValueOnce(Object.assign(new Error(), { status: 429 }))
      .mockRejectedValueOnce(Object.assign(new Error(), { status: 502 }))
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce({ appended: false, transcriptSegments: 1 })
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce({ appended: true, transcriptSegments: 2 });
    const up = new TranscriptUploader(send, warn, 0);
    up.push(turn);
    up.push(turn);
    await vi.advanceTimersByTimeAsync(3500);
    expect(up.sent).toBe(0);
    expect(up.failed).toBe(0);
    await vi.runAllTimersAsync();
    await up.flush();
    expect(send.mock.calls.map(([, count]) => count)).toEqual([0, 0, 0, 0, 0, 0, 1, 1]);
    expect(warn).not.toHaveBeenCalled();
    expect(up.sent).toBe(2);
  });

  it("reuses the unfilled position after a permanent rejection", async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error(), { status: 400 }))
      .mockResolvedValueOnce({ appended: true, transcriptSegments: 4 });
    const up = new TranscriptUploader(send, vi.fn(), 3);
    up.push(turn);
    up.push({ ...turn, text: "Next" });
    await up.flush();
    expect(send.mock.calls.map(([, count]) => count)).toEqual([3, 3]);
    expect(up.failed).toBe(1);
    expect(up.sent).toBe(1);
  });

  it.each([400, 401, 404, 409, 422])("does not retry HTTP %i or log the response", async (status) => {
    vi.useFakeTimers();
    const warn = vi.fn();
    const send = vi.fn().mockRejectedValue(Object.assign(new Error(turn.text), { status }));
    const up = new TranscriptUploader(send, warn, 0);
    up.push(turn);
    await vi.runAllTimersAsync();
    await up.flush();
    expect(send).toHaveBeenCalledOnce();
    expect(warn.mock.calls).toEqual([[status]]);
  });

  it("sends only once without retry support in the brief, even after a legacy success", async () => {
    const send = vi.fn().mockResolvedValueOnce({ transcriptSegments: 1 }).mockRejectedValue(new TypeError("lost response"));
    const up = new TranscriptUploader(send);
    up.push(turn);
    up.push(turn);
    await up.flush();
    expect(send).toHaveBeenCalledTimes(2);
    expect(up.failed).toBe(1);
  });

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
