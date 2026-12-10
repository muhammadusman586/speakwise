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

export interface Report {
  metrics: SpeechMetrics;
  scores: SkillScores;
  practiseNext: string[];
  generatedAt: string;
}
