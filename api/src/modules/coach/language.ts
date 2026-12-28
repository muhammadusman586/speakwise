import { learnerContext } from "../scenarios/learner.js";
import { z } from "zod";
import type { LanguageAnalysis, TranscriptSegment } from "../analysis/types.js";
import type { ChatMessage, JsonLlm } from "./llm.js";
import { logger } from "../../lib/logger.js";
import { explainLanguageName, type ExplainLanguage } from "../profile/levels.js";

export interface CallContext {
  scenarioTitle: string;
  aiRole: string;
  targetRole: string;
  level: string;
  explainIn?: ExplainLanguage;
}

export const MIN_WORDS_FOR_ANALYSIS = 12;

const correctionTypes = ["grammar", "tense", "article", "preposition", "word-choice", "word-order", "plural", "other"] as const;
const text = (max: number) => z.string().trim().min(1).max(max);
const shortened = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .transform((s) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…`));
const list = z
  .unknown()
  .optional()
  .transform((v): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]));

const analysisSchema = z.object({
  level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  summary: shortened(400).catch(""),
  grammarScore: z.number().min(0).max(100),
  structureScore: z.number().min(0).max(100),
  structureFeedback: shortened(300).catch(""),
  corrections: list,
  betterAnswers: list,
  wordUpgrades: list,
});
const correctionSchema = z.object({
  original: text(600),
  corrected: text(600),
  explanation: shortened(240),
  type: z.enum(correctionTypes).catch("other"),
});
const betterAnswerSchema = z.object({ question: shortened(400), original: shortened(1500), improved: text(1500), why: shortened(240) });
const wordUpgradeSchema = z.object({ original: text(200), better: text(200), example: shortened(240) });

type ListName = "corrections" | "betterAnswers" | "wordUpgrades";

const SYSTEM_PROMPT = `You are Speakwise, a warm, precise English speaking coach for non-native speakers (many from Pakistan and South Asia).
You receive the transcript of a spoken practice call. The learner's lines are marked LEARNER, the AI role-play partner's lines are marked PARTNER.
The transcript comes from speech-to-text, so ignore punctuation, capitalisation and filler words (um, uh, like). Judge only what the learner actually said.

Return ONE JSON object with exactly these keys:
- "level": the learner's estimated spoken English level on the CEFR scale: "A1","A2","B1","B2","C1" or "C2".
- "summary": 2 short, encouraging sentences in simple English: one thing they did well, the one most important thing to fix.
- "grammarScore": 0-100, based on errors per 100 learner words: 0-1 errors → 90-100; 2-4 → 75-89; 5-8 → 55-74; 9-12 → 40-54; more → below 40. Lower it further if errors block meaning.
- "structureScore": 0-100. How clear and organised the answers are: direct answer first, then a reason or example, then a short close (e.g. STAR for interview stories). Very short or rambling answers score lower.
- "structureFeedback": one sentence on how to organise answers better.
- "corrections": up to 10 real mistakes, most important first. Each: {"original": the learner's exact words (a short phrase or sentence copied from the transcript), "corrected": what a fluent professional would naturally say (not just the smallest fix: "I have did my graduation" → "I graduated", not "I have done my graduation"), "explanation": one simple sentence a learner understands, no grammar jargon unless explained, "type": one of "grammar","tense","article","preposition","word-choice","word-order","plural","other"}.
  Only real errors a teacher would correct in speech. Do not "correct" correct sentences, informal-but-correct spoken English, or speech-to-text mistakes. Common South Asian English patterns to watch for: present continuous for duration ("I am working here since 2 years"), "did my graduation", missing articles ("as software engineer"), "discuss about", "revert back", "do the needful", "pass out" for graduate, "less" for "short", wrong prepositions, missing past tense in stories.
  Combine errors in the same sentence into one correction where natural. Do not repeat a correction already listed in "corrections" inside "wordUpgrades".
- "betterAnswers": for up to 3 of the learner's most important answers: {"question": what the PARTNER asked (short), "original": the learner's answer (may be shortened with ...), "improved": how a confident speaker one CEFR level above them would say it out loud: natural spoken English, at most 70 words, same facts and meaning, nothing invented, "why": one sentence on what makes it better}.
- "wordUpgrades": up to 6 simple or weak words/phrases the learner used, with a stronger, natural alternative: {"original","better","example": a short example sentence using the better word in their context}.
Use empty arrays when there is nothing useful. Never invent things the learner did not say.`;

export function formatTranscript(segments: TranscriptSegment[]) {
  return [...segments]
    .sort((a, b) => a.start - b.start)
    .map((s, i) => `${i + 1}. ${s.speaker === "user" ? "LEARNER" : "PARTNER"}: ${s.text.trim()}`)
    .join("\n");
}

export function learnerWordCount(segments: TranscriptSegment[]) {
  return segments.filter((s) => s.speaker === "user").reduce((n, s) => n + (s.text.match(/[A-Za-z']+/g)?.length ?? 0), 0);
}

export function explainRule(lang: ExplainLanguage = "en") {
  if (lang === "en") return "";
  return (
    `\n\nLANGUAGE OF EXPLANATIONS: the learner asked for explanations in ${explainLanguageName(lang)}. ` +
    `Write "summary", "structureFeedback", every correction "explanation" and every betterAnswers "why" in ${explainLanguageName(lang)}. ` +
    `Keep English words, example phrases and grammar terms in English inside those sentences (e.g. 'since' ki jagah 'for' use karein). ` +
    `Everything else ("original", "corrected", "question", "improved", "better", "example") stays in English.`
  );
}

export function buildMessages(segments: TranscriptSegment[], ctx: CallContext): ChatMessage[] {
  return [
    { role: "system", content: SYSTEM_PROMPT + explainRule(ctx.explainIn) },
    {
      role: "user",
      content:
        `Practice scenario: ${ctx.scenarioTitle}. The PARTNER played: ${ctx.aiRole}. ` +
        learnerContext(ctx) +
        `\n\nTranscript:\n${formatTranscript(segments)}`,
    },
  ];
}

function readAnswer(raw: string) {
  const answer = analysisSchema.parse(JSON.parse(raw));
  const dropped: Partial<Record<ListName, Record<string, number>>> = {};
  const drop = (name: ListName, reason: string) => {
    const reasons = (dropped[name] ??= {});
    reasons[reason] = (reasons[reason] ?? 0) + 1;
  };
  const valid = <T>(name: ListName, schema: z.ZodType<T>) =>
    answer[name].flatMap((item) => {
      const result = schema.safeParse(item);
      if (result.success) return [result.data];
      drop(name, result.error.issues[0]!.code);
      return [];
    });
  const first = <T>(name: ListName, items: T[], max: number) => {
    items.slice(max).forEach(() => drop(name, "too_many"));
    return items.slice(0, max);
  };

  const key = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const same = (x: string, y: string) => key(x) === key(y);
  const found = {
    corrections: valid("corrections", correctionSchema),
    betterAnswers: valid("betterAnswers", betterAnswerSchema),
    wordUpgrades: valid("wordUpgrades", wordUpgradeSchema),
  };
  const allBad = Object.keys(dropped).length > 0 && Object.values(found).every((items) => !items.length);
  const corrections = first(
    "corrections",
    found.corrections.filter((c) => !same(c.original, c.corrected)),
    10,
  );
  const alreadyCorrected = (phrase: string) => corrections.some((c) => key(c.original).includes(key(phrase)));
  const analysis: LanguageAnalysis = {
    ...answer,
    grammarScore: Math.round(answer.grammarScore),
    structureScore: Math.round(answer.structureScore),
    corrections,
    betterAnswers: first("betterAnswers", found.betterAnswers, 3),
    wordUpgrades: first(
      "wordUpgrades",
      found.wordUpgrades.filter((w) => !same(w.original, w.better) && !alreadyCorrected(w.original)),
      6,
    ),
  };
  if (Object.keys(dropped).length) logger.warn({ dropped }, "language feedback items dropped");
  return { analysis, allBad };
}

export interface LanguageCoach {
  analyse(segments: TranscriptSegment[], ctx: CallContext): Promise<LanguageAnalysis>;
}

export class LlmLanguageCoach implements LanguageCoach {
  constructor(private llm: JsonLlm) {}

  async analyse(segments: TranscriptSegment[], ctx: CallContext) {
    const messages = buildMessages(segments, ctx);
    let lastError: unknown;
    let empty: LanguageAnalysis | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const { analysis, allBad } = readAnswer(await this.llm.completeJson(messages));
        if (!allBad) return analysis;
        empty = analysis;
      } catch (err) {
        lastError = err;
      }
    }
    if (empty) return empty;
    throw lastError instanceof Error ? lastError : new Error("Language analysis failed");
  }
}
