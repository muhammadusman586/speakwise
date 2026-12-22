import { buildAgentInstructions, scenarios } from "../src/modules/scenarios/data.js";
import { createSessionBody } from "../src/modules/sessions/schema.js";
import { describe, expect, it } from "vitest";
import { LlmLanguageCoach, buildMessages, explainRule, formatTranscript } from "../src/modules/coach/language.js";
import { LlmHintCoach, buildHintMessages } from "../src/modules/coach/hint.js";
import { toEnglishLevel, voiceStyle } from "../src/modules/profile/levels.js";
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

describe("explanations in Urdu", () => {
  it("asks for Roman Urdu explanations but English corrections", () => {
    const [system] = buildMessages(transcript, { ...ctx, explainIn: "roman-ur" });
    expect(system!.content).toContain("Roman Urdu");
    expect(system!.content).toContain('"corrected"');
  });

  it("adds nothing for English", () => {
    expect(explainRule("en")).toBe("");
    expect(buildMessages(transcript, ctx)[0]!.content).not.toContain("LANGUAGE OF EXPLANATIONS");
  });
});

describe("hints", () => {
  const req = {
    question: "Tell me about a challenge you faced.",
    scenarioTitle: "Job interview",
    aiRole: "Hiring manager",
    targetRole: "QA Engineer",
    englishLevel: "A2" as const,
    explainIn: "ur" as const,
  };
  const good = { starter: "One challenge I faced was...", ideas: ["What happened", "What you did"], phrases: ["I managed to"], tip: "پہلے صورتحال بتائیں۔" };

  it("pitches the hint at the learner's level and language", () => {
    const [system, user] = buildHintMessages({ ...req, said: "Last year I" });
    expect(system!.content).toContain("CEFR A2");
    expect(system!.content).toContain("Urdu");
    expect(user!.content).toContain("Last year I");
  });

  it("parses a hint and retries once on a bad answer", async () => {
    let n = 0;
    const llm: JsonLlm = { completeJson: async () => (n++ === 0 ? '{"starter":""}' : JSON.stringify(good)) };
    const hint = await new LlmHintCoach(llm).hint(req);
    expect(hint.starter).toBe(good.starter);
    expect(n).toBe(2);
  });

  it("speaks to a beginner more slowly than to an advanced learner", () => {
    expect(voiceStyle("A2").speechSpeed).toBeLessThan(voiceStyle("C1").speechSpeed);
    expect(voiceStyle("A2").minEndpointingDelayMs).toBeGreaterThan(voiceStyle("B2").minEndpointingDelayMs);
    expect(voiceStyle(null)).toEqual(voiceStyle("B1"));
    expect(toEnglishLevel("A1")).toBe("A2");
    expect(toEnglishLevel("C2")).toBe("C1");
  });
});

describe("learner background", () => {
  it.each(scenarios)("keeps $id neutral when no role is supplied", (scenario) => {
    const defaults = createSessionBody.parse({ scenarioId: scenario.id });
    expect(defaults).toMatchObject({ targetRole: "", level: "" });
    const context = { ...defaults, scenarioTitle: scenario.title, aiRole: scenario.aiRole };
    const prompts = [
      buildAgentInstructions(scenario, context),
      buildMessages(transcript, context)[1]!.content,
      buildHintMessages({ ...context, question: scenario.openingLine, englishLevel: null, explainIn: "en" })[1]!.content,
    ];
    for (const prompt of prompts) {
      expect(prompt).toContain("only what the learner says");
      expect(prompt).not.toMatch(/software engineer|junior|target role is|\{[^}]+\}/i);
    }
  });

  it("ignores seniority without a target role", () => {
    expect(createSessionBody.parse({ scenarioId: "viva", level: "senior" }).level).toBe("");
  });

  it("keeps explicit seniority in hints and supports a role alone", () => {
    const hint = buildHintMessages({ ...ctx, question: "Why?", englishLevel: null, explainIn: "en" });
    expect(hint[1]!.content).toContain("junior Frontend Developer");
    const role = createSessionBody.parse({ scenarioId: "job-interview", targetRole: "Teacher" });
    expect(buildAgentInstructions(scenarios[0]!, role)).toContain("target role is Teacher.");
  });
});
