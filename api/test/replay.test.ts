import { describe, expect, it } from "vitest";
import { computeMetrics } from "../src/modules/analysis/metrics.js";
import { buildMarkers } from "../src/modules/analysis/replay.js";
import type { Report, TranscriptSegment } from "../src/modules/analysis/types.js";

const agent = (start: number, end: number): TranscriptSegment => ({ speaker: "agent", text: "Question?", start, end });

describe("replay markers", () => {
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
