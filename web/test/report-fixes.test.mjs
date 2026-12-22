import test from "node:test";
import assert from "node:assert/strict";
import { highlightSentence, reportFixes, retryQuestion } from "../src/lib/report-fixes.ts";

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

test("retry uses the original coach turn for the matching learner phrase", () => {
  const transcript = [
    { speaker: "agent", text: "Where do you work?" },
    { speaker: "user", text: "At home." },
    { speaker: "agent", text: "How do you travel?" },
    { speaker: "user", text: "Well…" },
    { speaker: "user", text: "I GO by train." },
  ];
  assert.equal(retryQuestion({ original: "I go" }, transcript), "How do you travel?");
  assert.equal(retryQuestion({ original: "well I go" }, transcript), "How do you travel?");
  assert.equal(retryQuestion({ original: "rain" }, transcript), null);
  assert.equal(retryQuestion({ original: "At home", question: "Where?" }, transcript), "Where do you work?");
  assert.equal(retryQuestion({ original: "At...home", question: "Where?" }, []), "Where?");
});

test("retry never guesses between questions or uses an unrelated turn", () => {
  const transcript = [
    { speaker: "agent", text: "What went well?" },
    { speaker: "user", text: "The app." },
    { speaker: "agent", text: "What would you change?" },
    { speaker: "user", text: "The app design." },
  ];
  assert.equal(retryQuestion({ original: "app" }, transcript), null);
  assert.equal(retryQuestion({ original: "missing" }, transcript), null);
  assert.equal(retryQuestion({ original: "app" }, transcript.slice(1, 2)), null);
});
