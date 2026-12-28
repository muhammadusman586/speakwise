import { buildAgentInstructions, scenarios } from "../src/modules/scenarios/data.js";
import { createSessionBody } from "../src/modules/sessions/schema.js";
import { pino } from "pino";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logger, loggerOptions } from "../src/lib/logger.js";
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

describe("language coach with a partly bad answer", () => {
  const correction = (n: number, over = {}) => ({
    original: `I has ${n} cat`,
    corrected: `I have ${n} cats`,
    explanation: "Use have.",
    type: "grammar",
    ...over,
  });
  const answer = (n: number, over = {}) => ({
    question: `Question ${n}?`,
    original: `Answer ${n}`,
    improved: `Better answer ${n}`,
    why: "It is direct.",
    ...over,
  });
  const upgrade = (n: number, over = {}) => ({ original: `good${n}`, better: `great${n}`, example: "A great result.", ...over });
  const full = { ...valid, corrections: [correction(1), correction(2)], betterAnswers: [answer(1)], wordUpgrades: [upgrade(1)] };
  const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
  const times = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i + 1));

  const run = async (...answers: object[]) => {
    const warn = vi.spyOn(logger, "warn");
    const llm = llmReturning(...answers.map((a) => JSON.stringify(a)));
    const result = await new LlmLanguageCoach(llm).analyse(transcript, ctx);
    return { result, calls: llm.calls, logged: warn.mock.calls };
  };
  const isCutFrom = (short: string, long: string, max: number) => {
    expect(short.length).toBeLessThanOrEqual(max);
    expect(short.length).toBeGreaterThan(max - 20);
    expect(short.endsWith("…")).toBe(true);
    expect(long.startsWith(`${short.slice(0, -1)} `)).toBe(true);
  };
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["an empty field", { explanation: " " }, "too_small"],
    ["a null field", { corrected: null }, "invalid_type"],
    ["a mistake too long to show whole", { original: "a".repeat(601) }, "too_big"],
    ["a correction too long to show whole", { corrected: "a".repeat(601) }, "too_big"],
  ])("drops only the correction with %s and keeps the order", async (_name, over, reason) => {
    const { result, calls, logged } = await run({ ...full, corrections: [correction(1), correction(2, over), correction(3)] });
    expect(result.corrections).toEqual([correction(1), correction(3)]);
    expect(result.betterAnswers).toEqual(full.betterAnswers);
    expect(result.wordUpgrades).toEqual(full.wordUpgrades);
    expect(calls).toBe(1);
    expect(logged).toEqual([[{ dropped: { corrections: { [reason]: 1 } } }, "language feedback items dropped"]]);
  });

  it("drops bad better answers and word upgrades, whatever their shape", async () => {
    const { result, calls, logged } = await run({
      ...full,
      betterAnswers: [answer(1, { improved: "a".repeat(1501) }), answer(2)],
      wordUpgrades: ["good", null, upgrade(1, { better: "" }), upgrade(2, { better: "a".repeat(201) }), upgrade(3)],
    });
    expect(result.betterAnswers).toEqual([answer(2)]);
    expect(result.wordUpgrades).toEqual([upgrade(3)]);
    expect(calls).toBe(1);
    expect(logged[0]![0]).toEqual({ dropped: { betterAnswers: { too_big: 1 }, wordUpgrades: { invalid_type: 2, too_small: 1, too_big: 1 } } });
  });

  it("shortens long explanations and quotes between words", async () => {
    const long = words(400);
    const { result, calls, logged } = await run({
      ...full,
      summary: long,
      structureFeedback: long,
      corrections: [correction(1, { explanation: long })],
      betterAnswers: [answer(1, { question: long, original: long, why: long })],
      wordUpgrades: [upgrade(1, { example: long })],
    });
    isCutFrom(result.summary, long, 400);
    isCutFrom(result.structureFeedback, long, 300);
    isCutFrom(result.corrections[0]!.explanation, long, 240);
    isCutFrom(result.betterAnswers[0]!.question, long, 400);
    isCutFrom(result.betterAnswers[0]!.original, long, 1500);
    isCutFrom(result.betterAnswers[0]!.why, long, 240);
    isCutFrom(result.wordUpgrades[0]!.example, long, 240);
    expect(calls).toBe(1);
    expect(logged).toEqual([]);
  });

  it("leaves text at the limit alone and cuts one character over", async () => {
    const at = `${"a".repeat(200)} ${"b".repeat(39)}`;
    const { result } = await run({ ...full, corrections: [correction(1, { explanation: at }), correction(2, { explanation: `${at}b` })] });
    expect(result.corrections.map((c) => c.explanation)).toEqual([at, `${"a".repeat(200)}…`]);
  });

  it("keeps long fixes whole, because they are matched, read aloud or practised", async () => {
    const corrections = [correction(1, { original: "a".repeat(600), corrected: "b".repeat(600) })];
    const betterAnswers = [answer(1, { improved: "c".repeat(1500) })];
    const wordUpgrades = [upgrade(1, { original: "d".repeat(200), better: "e".repeat(200) })];
    const { result, calls } = await run({ ...full, corrections, betterAnswers, wordUpgrades });
    expect(result).toMatchObject({ corrections, betterAnswers, wordUpgrades });
    expect(calls).toBe(1);
  });

  it("keeps the first items when there are too many", async () => {
    const { result, calls, logged } = await run({
      ...full,
      corrections: times(13, correction),
      betterAnswers: times(5, answer),
      wordUpgrades: times(9, upgrade),
    });
    expect(result.corrections).toEqual(times(10, correction));
    expect(result.betterAnswers).toEqual(times(3, answer));
    expect(result.wordUpgrades).toEqual(times(6, upgrade));
    expect(calls).toBe(1);
    expect(logged[0]![0]).toEqual({ dropped: { corrections: { too_many: 3 }, betterAnswers: { too_many: 2 }, wordUpgrades: { too_many: 3 } } });
  });

  it.each(["corrections", "betterAnswers", "wordUpgrades"])("treats null or missing %s as empty", async (list) => {
    for (const value of [null, undefined]) {
      const { result, calls, logged } = await run({ ...full, [list]: value });
      expect(result).toEqual({ ...full, grammarScore: 61, [list]: [] });
      expect(calls).toBe(1);
      expect(logged).toEqual([]);
    }
  });

  it.each(["summary", "structureFeedback"])("does without a missing or empty %s", async (field) => {
    for (const value of [undefined, null, " "]) {
      const { result, calls } = await run({ ...full, [field]: value });
      expect(result).toEqual({ ...full, grammarScore: 61, [field]: "" });
      expect(calls).toBe(1);
    }
  });

  it.each([
    ["level", undefined],
    ["level", "Z9"],
    ["grammarScore", undefined],
    ["grammarScore", null],
    ["grammarScore", 101],
    ["structureScore", undefined],
    ["structureScore", "70"],
  ])("still fails after two tries when %s is %s", async (field, value) => {
    const llm = llmReturning(JSON.stringify({ ...full, [field]: value }));
    await expect(new LlmLanguageCoach(llm).analyse(transcript, ctx)).rejects.toThrow();
    expect(llm.calls).toBe(2);
  });

  const allBad = { ...full, corrections: [correction(1, { corrected: "" })], betterAnswers: null, wordUpgrades: "none" };
  const none = { corrections: [], betterAnswers: [], wordUpgrades: [] };

  it("asks once more when every item was bad", async () => {
    const { result, calls } = await run(allBad, full);
    expect(result.corrections).toEqual(full.corrections);
    expect(calls).toBe(2);
  });

  it("accepts an empty result when every item is bad twice", async () => {
    const { result, calls, logged } = await run(allBad, allBad, full);
    expect(result).toMatchObject({ level: "B1", ...none });
    expect(calls).toBe(2);
    expect(logged).toHaveLength(2);
  });

  it("keeps the level and scores when the second try fails", async () => {
    const { result, calls } = await run(allBad, { level: "Z9" });
    expect(result).toMatchObject({ level: "B1", grammarScore: 61, ...none });
    expect(calls).toBe(2);
  });

  it("does not ask again when the AI found nothing to fix", async () => {
    const { result, calls, logged } = await run({ ...full, ...none });
    expect(result).toMatchObject(none);
    expect(calls).toBe(1);
    expect(logged).toEqual([]);
  });

  it("never logs what the learner or the AI said", async () => {
    const lines: string[] = [];
    const log = pino({ ...loggerOptions, level: "info" }, { write: (line: string) => void lines.push(line) });
    vi.spyOn(logger, "warn").mockImplementation(((...args: Parameters<typeof log.warn>) => log.warn(...args)) as typeof logger.warn);
    const secret = "private words";
    const bad = {
      ...full,
      corrections: [{ original: secret, corrected: "", explanation: secret, [secret]: secret }, secret],
      wordUpgrades: [upgrade(1, { better: secret.repeat(50) })],
    };
    await new LlmLanguageCoach(llmReturning(JSON.stringify({ ...bad, betterAnswers: [] }))).analyse(transcript, ctx);
    for (const broken of [
      JSON.stringify({ ...bad, level: secret, grammarScore: secret, [secret]: secret }),
      secret,
      `{"level": ${secret}`,
      `"${secret}"`,
    ]) {
      const err = await new LlmLanguageCoach(llmReturning(broken)).analyse(transcript, ctx).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(Error);
      log.warn({ err }, "language analysis failed");
    }
    expect(lines).toHaveLength(6);
    expect(lines.join()).not.toContain("private");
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
