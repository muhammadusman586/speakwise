export interface Word {
  word: string;
  start: number;
  end: number;
  confidence?: number;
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
  grammar: number | null;
  structure: number | null;
  overall: number;
}

export interface PronunciationItem {
  word: string;
  confidence: number;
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

/** The call recording saved by the learner's browser. `offsetSec` is where call time 0 falls in the audio. */
export interface RecordingInfo {
  mime: string;
  bytes: number;
  offsetSec: number;
  durationSec: number;
  savedAt: string;
  parts?: number;
}

/** The learner's code at the end of a technical interview. */
export interface CodeSnapshot {
  code: string;
  run: {
    passed: number;
    total: number;
    results: { passed: boolean; input: string; expected: string; actual: string; error?: string }[];
    fatalError?: string;
  } | null;
  savedAt: string;
}

export interface TechnicalResult {
  problemId: string;
  problemTitle: string;
  code: string;
  /** Null when the tests were never run. */
  passed: number | null;
  total: number;
  fatalError?: string;
}

export interface Report {
  technical?: TechnicalResult;
  metrics: SpeechMetrics;
  scores: SkillScores;
  practiseNext: string[];
  generatedAt: string;
  pronunciation?: PronunciationItem[];
  language?: LanguageFeedback | null;
}
