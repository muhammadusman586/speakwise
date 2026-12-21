import { expect, it } from "vitest";
import { prepareCall } from "../src/continuation.js";
import { toSegment } from "../src/transcript.js";

const brief = {
  sessionId: "practice",
  scenario: { id: "viva", title: "Viva", aiRole: "Examiner", durationMin: 5 },
  instructions: "Stay in role.",
  openingLine: "Introduce yourself.",
  englishLevel: null,
};

it("preserves the first greeting and clock for new calls", () => {
  expect(prepareCall(brief, 100_000)).toEqual({ brief, messages: [], callStartMs: 100_000 });
});

it("resumes at the stored offset with role-separated history and no repeat question", () => {
  const run = prepareCall({ ...brief, elapsedSec: 37.5, recentTurns: [
    { speaker: "agent", text: "Why?" },
    { speaker: "user", text: "I like it." },
  ] }, 100_000);
  expect(run.brief.openingLine).not.toBe(brief.openingLine);
  expect(run.messages).toEqual([{ role: "assistant", content: "Why?" }, { role: "user", content: "I like it." }]);
  expect(toSegment({ role: "assistant", text: "Welcome back.", startedSpeakingAt: 100, createdAt: 101_000 }, run.callStartMs))
    .toMatchObject({ start: 37.5, end: 38.5 });
});
