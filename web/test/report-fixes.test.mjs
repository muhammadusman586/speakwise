import test from "node:test";
import assert from "node:assert/strict";
import { highlightSentence, reportFixes } from "../src/lib/report-fixes.ts";

const language = {
  corrections: [{ original: "I goes", corrected: "I go", explanation: "Use go with I." }],
  betterAnswers: [{ original: "At home.", improved: "I work at home.", question: "Where?", why: "Use a full sentence." }],
  wordUpgrades: [{ original: "make", better: "Build", example: "I build apps." }],
};

test("one list keeps the coach's order unless a fix recurs in more calls", () => {
  const fixes = reportFixes(language, []);
  assert.deepEqual(fixes.map(f => f.kind), ["grammar", "answer", "words"]);
  assert.equal(fixes[1].question, "Where?");
  const ranked = reportFixes(language, [
    { kind: "words", corrected: "build.", count: 3 },
    { kind: "grammar", corrected: "I go", count: 2 },
    { kind: "pronunciation", corrected: "I work at home", count: 10 },
  ]);
  assert.deepEqual(ranked, [fixes[2], fixes[0], fixes[1]]);
});

test("a clean report quotes only the learner, even on older transcripts", () => {
  assert.deepEqual(reportFixes({ corrections: [], betterAnswers: [], wordUpgrades: [] }, []), []);
  assert.equal(highlightSentence([]), undefined);
  assert.equal(highlightSentence([
    { speaker: "agent", text: "Please describe the project in detail." },
    { speaker: "user", text: "Um, I worked on it for a long time. I led the team." },
  ]), "I led the team.");
});
