import { z } from "zod";
import type { LanguageAnalysis, TranscriptSegment } from "../analysis/types.js";
import type { ChatMessage, JsonLlm } from "./llm.js";
import { explainLanguageName, type ExplainLanguage } from "../profile/levels.js";

export interface CallContext {
  scenarioTitle: string;
  aiRole: string;
  targetRole: string;
  level: string;
  /** Language for explanations. Defaults to English. */
  explainIn?: ExplainLanguage;
}

/** Fewer user words than this and there is not enough English to judge. */
export const MIN_WORDS_FOR_ANALYSIS = 12;

const correctionTypes = ["grammar", "tense", "article", "preposition", "word-choice", "word-order", "plural", "other"] as const;
const text = (max: number) => z.string().trim().min(1).max(max);

/** The model's answer must match this exactly; anything else is rejected and retried once. */
export const analysisSchema = z.object({
  level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  summary: text(400),
  grammarScore: z.number().min(0).max(100),
  structureScore: z.number().min(0).max(100),
  structureFeedback: text(300),
  corrections: z
    .array(z.object({ original: text(300), corrected: text(300), explanation: text(240), type: z.enum(correctionTypes).catch("other") }))
    .max(12),
  betterAnswers: z.array(z.object({ question: text(400), original: text(1500), improved: text(700), why: text(240) })).max(4),
  wordUpgrades: z.array(z.object({ original: text(60), better: text(60), example: text(240) })).max(8),
});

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

/** Formats the transcript as numbered lines for the model. */
export function formatTranscript(segments: TranscriptSegment[]) {
  return [...segments]
    .sort((a, b) => a.start - b.start)
    .map((s, i) => `${i + 1}. ${s.speaker === "user" ? "LEARNER" : "PARTNER"}: ${s.text.trim()}`)
    .join("\n");
}

export function learnerWordCount(segments: TranscriptSegment[]) {
  return segments.filter((s) => s.speaker === "user").reduce((n, s) => n + (s.text.match(/[A-Za-z']+/g)?.length ?? 0), 0);
}

/** Extra rule when the learner wants explanations in Urdu or Roman Urdu. */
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
        `The learner is practising for a ${ctx.level} ${ctx.targetRole} role.\n\nTranscript:\n${formatTranscript(segments)}`,
    },
  ];
}

/** Drops corrections that change nothing and caps list lengths. */
function tidy(a: z.infer<typeof analysisSchema>): LanguageAnalysis {
  const key = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const same = (x: string, y: string) => key(x) === key(y);
  const corrections = a.corrections.filter((c) => !same(c.original, c.corrected)).slice(0, 10);
  // A word upgrade for a phrase that is already corrected above just repeats it.
  const alreadyCorrected = (phrase: string) => corrections.some((c) => key(c.original).includes(key(phrase)));
  return {
    ...a,
    grammarScore: Math.round(a.grammarScore),
    structureScore: Math.round(a.structureScore),
    corrections,
    betterAnswers: a.betterAnswers.slice(0, 3),
    wordUpgrades: a.wordUpgrades.filter((w) => !same(w.original, w.better) && !alreadyCorrected(w.original)).slice(0, 6),
  };
}

export interface LanguageCoach {
  analyse(segments: TranscriptSegment[], ctx: CallContext): Promise<LanguageAnalysis>;
}

export class LlmLanguageCoach implements LanguageCoach {
  constructor(private llm: JsonLlm) {}

  async analyse(segments: TranscriptSegment[], ctx: CallContext) {
    const messages = buildMessages(segments, ctx);
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await this.llm.completeJson(messages);
        return tidy(analysisSchema.parse(JSON.parse(raw)));
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Language analysis failed");
  }
}
