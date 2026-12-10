import { z } from "zod";
import type { ChatMessage, JsonLlm } from "./llm.js";
import { explainLanguageName, type EnglishLevel, type ExplainLanguage } from "../profile/levels.js";

export interface HintRequest {
  question: string;
  said?: string;
  scenarioTitle: string;
  aiRole: string;
  targetRole: string;
  englishLevel: EnglishLevel | null;
  explainIn: ExplainLanguage;
}

export interface Hint {
  /** The first half of an answer the learner can say out loud and finish themselves. */
  starter: string;
  /** Two or three short things they could talk about. */
  ideas: string[];
  /** Useful words or phrases for this answer. */
  phrases: string[];
  /** One short tip on how to answer, in the learner's chosen language. */
  tip: string;
}

const line = (max: number) => z.string().trim().min(1).max(max);
export const hintSchema = z.object({
  starter: line(200),
  ideas: z.array(line(120)).min(1).max(3),
  phrases: z.array(line(60)).max(4).default([]),
  tip: line(240),
});

const levelGuide: Record<EnglishLevel, string> = {
  A2: "very simple words and short sentences (CEFR A2)",
  B1: "simple, common words (CEFR B1)",
  B2: "natural professional English (CEFR B2)",
  C1: "polished, confident professional English (CEFR C1)",
};

export function buildHintMessages(req: HintRequest): ChatMessage[] {
  const level = levelGuide[req.englishLevel ?? "B1"];
  const lang = explainLanguageName(req.explainIn);
  return [
    {
      role: "system",
      content: `You help an English learner who is stuck in the middle of a spoken practice call. They pressed "I'm stuck" and need a quick nudge, not a full answer.
Return ONE JSON object with exactly these keys:
- "starter": the opening of an answer they can say out loud right now, in ${level}. 8 to 18 words, first person, ending with "..." so they finish it with their own details. Never invent facts about them (no company names, numbers or degrees); use placeholders only if needed, like "[your project]".
- "ideas": 2 or 3 very short points (max 8 words each, in English) they could talk about.
- "phrases": up to 3 useful English phrases for this answer.
- "tip": one short, kind sentence in ${lang} on how to answer this kind of question. If the language is Urdu or Roman Urdu, keep any English example words in English.
${req.said ? "If they already started an answer, make the starter continue naturally from what they said." : ""}`.trim(),
    },
    {
      role: "user",
      content:
        `Call: ${req.scenarioTitle}. The partner (${req.aiRole}) just asked: "${req.question}"\n` +
        `The learner is practising for: ${req.targetRole}.` +
        (req.said ? `\nWhat the learner has said so far: "${req.said}"` : ""),
    },
  ];
}

export interface HintCoach {
  hint(req: HintRequest): Promise<Hint>;
}

export class LlmHintCoach implements HintCoach {
  constructor(private llm: JsonLlm) {}

  async hint(req: HintRequest) {
    const messages = buildHintMessages(req);
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await this.llm.completeJson(messages, { temperature: 0.5, timeoutMs: 15_000 });
        return hintSchema.parse(JSON.parse(raw));
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Could not make a hint");
  }
}
