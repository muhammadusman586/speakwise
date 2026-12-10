import { describe, expect, it } from "vitest";
import { LlmLanguageCoach, buildMessages, formatTranscript } from "../src/modules/coach/language.js";
import type { JsonLlm } from "../src/modules/coach/llm.js";
import { findPronunciationIssues } from "../src/modules/analysis/metrics.js";
import type { TranscriptSegment } from "../src/modules/analysis/types.js";

const transcript: TranscriptSegment[] = [
  { speaker: "user", text: "I am working here since 2 years.", start: 3, end: 6 },
  { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 2 },
];
const ctx = { scenarioTitle: "Job interview", aiRole: "Hiring manager", targetRole: "Frontend Developer", level: "junior" };

const valid = {
  level: "B1",
  summary: "Good effort.",
  grammarScore: 61.4,
  structureScore: 70,
  structureFeedback: "Answer first, then explain.",
  corrections: [
    { original: "I am working here since 2 years", corrected: "I have been working here for 2 years", explanation: "Use present perfect for duration.", type: "tense" },
    { original: "It is fine.", corrected: "It is fine", explanation: "No change.", type: "grammar" },
    { original: "discuss about it", corrected: "discuss it", explanation: "'Discuss' needs no 'about'.", type: "made-up-type" },
  ],
  betterAnswers: [],
  wordUpgrades: [
    { original: "good", better: "good", example: "x" },
    { original: "discuss about", better: "discuss", example: "x" },
    { original: "very nice", better: "impressive", example: "The demo was impressive." },
  ],
};

function llmReturning(...answers: string[]): JsonLlm & { calls: number } {
  const llm = { calls: 0, completeJson: async () => answers[Math.min(llm.calls++, answers.length - 1)]! };
  return llm;
}

describe("language coach", () => {
  it("orders the transcript and labels speakers", () => {
    expect(formatTranscript(transcript)).toBe("1. PARTNER: Tell me about yourself.\n2. LEARNER: I am working here since 2 years.");
    const [system, user] = buildMessages(transcript, ctx);
    expect(system!.content).toContain("JSON");
    expect(user!.content).toContain("junior Frontend Developer");
  });

  it("parses, rounds scores and drops corrections that change nothing", async () => {
    const result = await new LlmLanguageCoach(llmReturning(JSON.stringify(valid))).analyse(transcript, ctx);
    expect(result.grammarScore).toBe(61);
    expect(result.corrections.map((c) => c.corrected)).toEqual(["I have been working here for 2 years", "discuss it"]);
    expect(result.corrections[1]!.type).toBe("other");
    expect(result.wordUpgrades.map((w) => w.better)).toEqual(["impressive"]);
  });

  it("retries once when the model returns something invalid", async () => {
    const llm = llmReturning("not json", JSON.stringify(valid));
    await expect(new LlmLanguageCoach(llm).analyse(transcript, ctx)).resolves.toMatchObject({ level: "B1" });
    expect(llm.calls).toBe(2);
  });

  it("gives up after two bad answers", async () => {
    const llm = llmReturning(JSON.stringify({ level: "Z9" }));
    await expect(new LlmLanguageCoach(llm).analyse(transcript, ctx)).rejects.toThrow();
    expect(llm.calls).toBe(2);
  });
});

describe("pronunciation", () => {
  it("lists unclear words once, lowest confidence first, skipping fillers and tiny words", () => {
    const segs: TranscriptSegment[] = [
      {
        speaker: "user",
        text: "um I worked on the architecture of a payment system",
        start: 0,
        end: 5,
        words: [
          { word: "um", start: 0, end: 0.2, confidence: 0.1 },
          { word: "I", start: 0.3, end: 0.4, confidence: 0.2 },
          { word: "worked", start: 0.5, end: 0.8, confidence: 0.95 },
          { word: "on", start: 0.9, end: 1, confidence: 0.9 },
          { word: "the", start: 1, end: 1.1, confidence: 0.3 },
          { word: "architecture", start: 1.2, end: 2, confidence: 0.42 },
          { word: "of", start: 2, end: 2.1, confidence: 0.9 },
          { word: "a", start: 2.1, end: 2.2, confidence: 0.9 },
          { word: "payment", start: 2.3, end: 2.8, confidence: 0.6 },
          { word: "system", start: 2.9, end: 3.3, confidence: 0.9 },
        ],
      },
      { speaker: "user", text: "Architecture.", start: 6, end: 7, words: [{ word: "Architecture.", start: 6, end: 7, confidence: 0.7 }] },
    ];
    const items = findPronunciationIssues(segs);
    expect(items.map((i) => i.word)).toEqual(["architecture", "payment"]);
    expect(items[0]!.confidence).toBe(0.42);
    expect(items[0]!.context).toContain("architecture of a payment");
  });
});
