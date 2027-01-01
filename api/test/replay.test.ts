import { describe, expect, it } from "vitest";
import { computeMetrics } from "../src/modules/analysis/metrics.js";
import { buildMarkers } from "../src/modules/analysis/replay.js";
import type { Report, TranscriptSegment } from "../src/modules/analysis/types.js";

const agent = (start: number, end: number): TranscriptSegment => ({ speaker: "agent", text: "Question?", start, end });

describe("replay markers", () => {
  it("marks a gap between learner segments without disqualifying either strong answer", () => {
    const text = "I led the checkout rebuild last year and we cut the page load time in half for our users";
    const segments: TranscriptSegment[] = [
      { speaker: "user", text, start: 13, end: 21 },
      { speaker: "user", text, start: 0, end: 8 },
    ];
    expect(computeMetrics(segments).pauses.longPauses).toBe(1);
    expect(buildMarkers(segments, null)).toMatchObject([
      { kind: "strong", at: 0 },
      { kind: "pause", at: 8, end: 13, label: "Long pause", detail: "5.0s mid-answer" },
      { kind: "strong", at: 13 },
    ]);
  });

  it("ignores overlaps and two-second gaps and treats a coach turn as a response delay", () => {
    const segments: TranscriptSegment[] = [
      { speaker: "user", text: "First", start: 0, end: 3 },
      { speaker: "user", text: "Next", start: 2, end: 4 },
      { speaker: "user", text: "Last", start: 6, end: 7 },
      agent(8, 9),
      { speaker: "user", text: "Yes", start: 14, end: 15 },
    ];
    expect(computeMetrics(segments).pauses).toEqual({ longPauses: 0, longestPauseSec: 2, slowStarts: 1, avgResponseDelaySec: 5 });
    expect(buildMarkers(segments, null)).toMatchObject([{ kind: "slow-start", at: 9, end: 14 }]);
  });

  it("matches the report across seeded transcripts with mixed word timings and speakers", () => {
    let seed = 99;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    for (let trial = 0; trial < 100; trial++) {
      let time = 0;
      const segments = Array.from({ length: trial + 1 }, (): TranscriptSegment => {
        const start = time;
        time += 4 + Math.floor(random() * 8);
        if (random() < 0.25) return agent(start, start + 6);
        const segment: TranscriptSegment = { speaker: "user", text: "Um yes", start, end: start + 6 };
        if (random() < 0.5) {
          segment.words = [
            { word: "Um", start, end: start + 1 },
            { word: "yes", start: start + 4, end: start + 6 },
          ];
        }
        return segment;
      }).reverse();
      const { longPauses, slowStarts } = computeMetrics(segments).pauses;
      const marks = buildMarkers(segments, null);
      expect(marks.filter((m) => m.kind === "pause")).toHaveLength(longPauses);
      expect(marks.filter((m) => m.kind === "slow-start")).toHaveLength(slowStarts);
    }
  });

  it("places a filler at the word that was said", () => {
    const seg: TranscriptSegment = {
      speaker: "user",
      text: "So um I build apps",
      start: 3,
      end: 5,
      words: [
        { word: "So", start: 3, end: 3.2 },
        { word: "um", start: 3.4, end: 3.6 },
        { word: "I", start: 3.8, end: 3.9 },
        { word: "build", start: 4, end: 4.3 },
        { word: "apps", start: 4.4, end: 5 },
      ],
    };
    const m = buildMarkers([agent(0, 2.5), seg], null);
    expect(m).toEqual([{ kind: "filler", at: 3.4, label: '"um"', detail: "Filler word" }]);
  });

  it("marks the same fillers the report counts", () => {
    const seg: TranscriptSegment = { speaker: "user", text: "Um, I like Go and, like, I use it, like most teams. You know, um, it works.", start: 3, end: 9 };
    const markers = buildMarkers([agent(0, 2.5), seg], null).filter((x) => x.kind === "filler");
    expect(markers.filter((x) => x.label === '"like"')).toHaveLength(2);
    expect(markers).toHaveLength(computeMetrics([agent(0, 2.5), seg]).fillers.total);
  });

  it("finds slow starts, long pauses and rushed answers", () => {
    const fast: TranscriptSegment = { speaker: "user", text: "one two three four five six seven eight nine ten", start: 10, end: 12 };
    const paused: TranscriptSegment = {
      speaker: "user",
      text: "I worked there",
      start: 13,
      end: 18,
      words: [
        { word: "I", start: 13, end: 13.2 },
        { word: "worked", start: 13.3, end: 13.6 },
        { word: "there", start: 17, end: 18 },
      ],
    };
    const kinds = buildMarkers([agent(0, 6), fast, paused], null).map((x) => x.kind);
    expect(kinds).toEqual(["slow-start", "fast", "pause"]);
  });

  it("marks clean, steady answers as strong", () => {
    const text = "I led the checkout rebuild last year and we cut the page load time in half for our users";
    const good: TranscriptSegment = { speaker: "user", text, start: 2.5, end: 10.5 };
    const m = buildMarkers([agent(0, 2), good], null);
    expect(m.map((x) => x.kind)).toEqual(["strong"]);
  });

  it("links grammar corrections to the answer they came from", () => {
    const seg: TranscriptSegment = { speaker: "user", text: "Yes, I am working here since two years.", start: 3, end: 6 };
    const report = {
      language: {
        status: "ready",
        generatedAt: "",
        corrections: [{ original: "I am working here since two years", corrected: "I have been working here for two years", explanation: "", type: "tense" }],
      },
    } as unknown as Report;
    const g = buildMarkers([agent(0, 2.5), seg], report).find((x) => x.kind === "grammar");
    expect(g).toMatchObject({ at: 3, end: 6, detail: '"I am working here since two years" → "I have been working here for two years"' });
  });

  it("keeps late grammar and strong answers and matches report counts across 15 minutes", () => {
    const segments: TranscriptSegment[] = Array.from({ length: 89 }, (_, i) => ({
      speaker: "user",
      text: i === 88 ? "Um, maybe they builds shops." : "Um, maybe we could start here.",
      start: i * 10,
      end: i * 10 + 10,
    }));
    segments.push({
      speaker: "user",
      text: "I led the checkout rebuild last year and we cut the page load time in half for our users",
      start: 890,
      end: 900,
    });
    const report = {
      language: {
        status: "ready",
        corrections: [{ original: "they builds shops", corrected: "they build shops" }],
      },
    } as unknown as Report;

    const markers = buildMarkers(segments, report);
    const metrics = computeMetrics(segments);
    expect.soft(markers.filter((m) => m.kind === "filler")).toHaveLength(metrics.fillers.total);
    expect.soft(markers.filter((m) => m.kind === "hedge")).toHaveLength(metrics.hedges.total);
    expect.soft(markers.find((m) => m.kind === "grammar")).toMatchObject({ at: 880 });
    expect(markers.at(-1)).toMatchObject({ kind: "strong", at: 890, end: 900 });
  });
});
