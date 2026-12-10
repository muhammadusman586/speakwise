import { describe, expect, it } from "vitest";
import { buildReport, computeMetrics } from "../src/modules/analysis/metrics.js";
import type { TranscriptSegment } from "../src/modules/analysis/types.js";

const call: TranscriptSegment[] = [
  { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 2 },
  // 3.5 s slow start
  { speaker: "user", text: "Um, so basically I am a developer and, like, I build web apps. I think maybe I am good at it.", start: 5.5, end: 15.5,
    words: [
      { word: "um", start: 5.5, end: 5.8, confidence: 0.9 },
      { word: "so", start: 6, end: 6.2, confidence: 0.95 },
      { word: "basically", start: 9, end: 9.6, confidence: 0.4 }, // 2.8 s pause before
    ] },
  { speaker: "agent", text: "What do you like about it?", start: 16, end: 18 },
  { speaker: "user", text: "I like solving problems for users.", start: 18.5, end: 21 },
];

describe("computeMetrics", () => {
  const m = computeMetrics(call);

  it("counts only the user's words and speaking time", () => {
    expect(m.totalWords).toBe(27);
    expect(m.speakingTimeSec).toBe(12.5);
    expect(m.wordsPerMinute).toBe(130);
  });

  it("finds fillers but not the verb 'like'", () => {
    expect(m.fillers.breakdown).toEqual({ um: 1, basically: 1, like: 1 });
    expect(m.fillers.total).toBe(3);
  });

  it("finds hedges", () => {
    expect(m.hedges.breakdown).toEqual({ "i think": 1, maybe: 1 });
  });

  it("detects slow starts and long pauses", () => {
    expect(m.pauses.slowStarts).toBe(1);
    expect(m.pauses.longPauses).toBe(1);
    expect(m.pauses.longestPauseSec).toBe(2.8);
    expect(m.pauses.avgResponseDelaySec).toBe(2);
  });

  it("reports unclear words from low confidence", () => {
    expect(m.clarity.unclearWords).toEqual(["basically"]);
  });
});

describe("buildReport", () => {
  it("scores 0-100 and gives at most three tips", () => {
    const r = buildReport(call);
    for (const v of Object.values(r.scores)) if (v !== null) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(100);
    expect(r.scores.pace).toBe(100);
    expect(r.practiseNext.length).toBeGreaterThan(0);
    expect(r.practiseNext.length).toBeLessThanOrEqual(3);
  });

  it("handles silence without dividing by zero", () => {
    const r = buildReport([{ speaker: "agent", text: "Hello?", start: 0, end: 1 }]);
    expect(r.metrics.wordsPerMinute).toBe(0);
    expect(Number.isFinite(r.scores.overall)).toBe(true);
  });
});
