export interface Word {
  word: string;
  start: number; // seconds from call start
  end: number;
  confidence?: number; // 0..1 from speech-to-text
}

export interface TranscriptSegment {
  speaker: "user" | "agent";
  text: string;
  start: number;
  end: number;
  words?: Word[];
}

export interface SpeechMetrics {
  totalWords: number;
  speakingTimeSec: number;
  wordsPerMinute: number;
  fillers: { total: number; perMinute: number; breakdown: Record<string, number> };
  hedges: { total: number; breakdown: Record<string, number> };
  pauses: { longPauses: number; longestPauseSec: number; slowStarts: number; avgResponseDelaySec: number | null };
  clarity: { avgConfidence: number | null; unclearWords: string[] };
}

export interface SkillScores {
  fluency: number;
  pace: number;
  pauses: number;
  clarity: number | null;
  confidence: number;
  /** Filled in later by the language model pass. */
  grammar: number | null;
  structure: number | null;
  overall: number;
}

/** A word the speech-to-text engine was unsure about: usually a pronunciation problem. */
export interface PronunciationItem {
  word: string;
  confidence: number;
  /** The words around it, so the learner remembers where they said it. */
  context: string;
}

export type CorrectionType = "grammar" | "tense" | "article" | "preposition" | "word-choice" | "word-order" | "plural" | "other";
export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export interface Correction {
  original: string;
  corrected: string;
  explanation: string;
  type: CorrectionType;
}

export interface BetterAnswer {
  question: string;
  original: string;
  improved: string;
  why: string;
}

export interface WordUpgrade {
  original: string;
  better: string;
  example: string;
}

/** What the language model found. Produced in the background after the call; see LanguageFeedback.status. */
export interface LanguageAnalysis {
  level: CefrLevel;
  summary: string;
  grammarScore: number;
  structureScore: number;
  structureFeedback: string;
  corrections: Correction[];
  betterAnswers: BetterAnswer[];
  wordUpgrades: WordUpgrade[];
}

export type LanguageFeedback =
  | { status: "pending"; startedAt: string }
  | { status: "failed"; error: string; failedAt: string }
  | { status: "skipped"; reason: string }
  | ({ status: "ready"; generatedAt: string } & LanguageAnalysis);

export interface Report {
  metrics: SpeechMetrics;
  scores: SkillScores;
  practiseNext: string[];
  generatedAt: string;
  /** Missing on reports made before pronunciation feedback existed. */
  pronunciation?: PronunciationItem[];
  /** Grammar, better answers and word upgrades. Null when no language coach is configured. */
  language?: LanguageFeedback | null;
}
