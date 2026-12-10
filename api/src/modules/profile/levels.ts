import type { CefrLevel } from "../analysis/types.js";

/** Levels Speakwise adapts to. A1 learners are coached as A2, C2 as C1. */
export const ENGLISH_LEVELS = ["A2", "B1", "B2", "C1"] as const;
export type EnglishLevel = (typeof ENGLISH_LEVELS)[number];

/** Language used for grammar explanations and hints. Example sentences always stay in English. */
export const EXPLAIN_LANGUAGES = ["en", "ur", "roman-ur"] as const;
export type ExplainLanguage = (typeof EXPLAIN_LANGUAGES)[number];

export function toEnglishLevel(level: CefrLevel): EnglishLevel {
  if (level === "A1") return "A2";
  if (level === "C2") return "C1";
  return level;
}

export interface VoiceStyle {
  /** Instructions added to the role-play prompt. */
  instructions: string;
  /** Text-to-speech speed (1 = normal). */
  speechSpeed: number;
  /** How long the coach waits after the learner stops talking before it replies, in ms. Beginners need longer to think. */
  minEndpointingDelayMs: number;
  maxEndpointingDelayMs: number;
}

const styles: Record<EnglishLevel, VoiceStyle> = {
  A2: {
    instructions:
      "The learner is a beginner (CEFR A2). Speak slowly and clearly in very short, simple sentences (under 12 words each). " +
      "Use only common everyday words and no idioms or phrasal verbs. Ask one simple, concrete question at a time. " +
      "If the learner seems stuck or gives a very short answer, rephrase the question more simply or offer two choices. Be patient and warm.",
    speechSpeed: 0.85,
    minEndpointingDelayMs: 1200,
    maxEndpointingDelayMs: 6000,
  },
  B1: {
    instructions:
      "The learner is at an intermediate level (CEFR B1). Speak clearly with simple sentences and common vocabulary. " +
      "Avoid idioms and rare words. Ask one clear question at a time; if they struggle, rephrase it once more simply.",
    speechSpeed: 0.92,
    minEndpointingDelayMs: 800,
    maxEndpointingDelayMs: 4500,
  },
  B2: {
    instructions:
      "The learner is upper-intermediate (CEFR B2). Speak naturally at a normal pace, as a real professional would. " +
      "Ask follow-up questions that push for detail and examples.",
    speechSpeed: 1,
    minEndpointingDelayMs: 500,
    maxEndpointingDelayMs: 3000,
  },
  C1: {
    instructions:
      "The learner is advanced (CEFR C1). Speak naturally and fluently, including common idioms. " +
      "Ask challenging follow-up questions, push back on weak points and expect precise, well-structured answers.",
    speechSpeed: 1,
    minEndpointingDelayMs: 500,
    maxEndpointingDelayMs: 3000,
  },
};

/** How the voice coach speaks to a learner at this level. Unknown level → B1, a safe middle. */
export function voiceStyle(level: EnglishLevel | null): VoiceStyle {
  return styles[level ?? "B1"];
}

export function explainLanguageName(lang: ExplainLanguage) {
  return lang === "ur" ? "Urdu (Urdu script)" : lang === "roman-ur" ? "Roman Urdu (Urdu written in English letters, as Pakistanis text)" : "simple English";
}
