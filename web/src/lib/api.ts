import type { Goal } from "./goals";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export interface Scenario {
  id: string;
  kind: "practice" | "placement" | "drill";
  title: string;
  aiRole: string;
  openingLine: string;
  description: string;
  focusSkills: string[];
  defaultDurationMin: number;
  /** Timed calls (the daily drill) end on their own at this point. */
  timeLimitSec?: number;
}

export interface PracticeSession {
  id: string;
  scenarioId: string;
  targetRole: string;
  level: string;
  englishLevel: EnglishLevel | null;
  hintsUsed?: number;
  status: "created" | "in_progress" | "ending" | "completed";
  createdAt: string;
  completedAt?: string;
  transcriptSegments?: number;
  report: Report | null;
  problemId?: string | null;
  /** Daily drills: the tip being practised. */
  focus?: string | null;
}

export interface TranscriptSegment {
  speaker: "user" | "agent";
  text: string;
  start: number;
  end: number;
}

export interface Problem {
  id: string;
  title: string;
  difficulty: "easy" | "medium";
  pattern: string;
  functionName: string;
  statement: string;
  examples: { input: string; output: string; note?: string }[];
  starterCode: string;
  tests: { args: unknown[]; expected: unknown }[];
  compare?: "exact" | "unordered";
}

export type HelpLevel = "own" | "check-ins" | "dictated";

export interface ProblemProgress {
  problemId: string;
  title: string;
  pattern: string;
  difficulty: Problem["difficulty"];
  status: "new" | "tried" | "solved";
  attempts: number;
  bestPassed: number;
  totalTests: number;
  help: HelpLevel | null;
  bestTimeSec: number | null;
  lastAt: string | null;
}

export interface MentorSuggestion {
  problemId: string;
  title: string;
  pattern: string;
  reason: string;
}

export interface MentorProgress {
  solved: number;
  total: number;
  solvedOnOwn: number;
  patterns: { pattern: string; solved: boolean }[];
  problems: ProblemProgress[];
  next: MentorSuggestion | null;
  suggestions?: MentorSuggestion[];
}

export const HELP_LABEL: Record<HelpLevel, string> = {
  own: "Solved on your own",
  "check-ins": "Solved with check-ins",
  dictated: "Solved with a dictated line",
};

export interface TestResult {
  passed: boolean;
  input: string;
  expected: string;
  actual: string;
  error?: string;
}

export interface TestRun {
  passed: number;
  total: number;
  results: TestResult[];
  fatalError?: string;
}

export interface CodeSnapshot {
  code: string;
  run: TestRun | null;
  savedAt: string;
}

export interface TechnicalResult {
  problemId: string;
  problemTitle: string;
  code: string;
  passed: number | null;
  total: number;
  fatalError?: string;
}

export interface Report {
  technical?: TechnicalResult;
  metrics: {
    totalWords: number;
    speakingTimeSec: number;
    wordsPerMinute: number;
    fillers: { total: number; perMinute: number; breakdown: Record<string, number> };
    hedges: { total: number; breakdown: Record<string, number> };
    pauses: { longPauses: number; longestPauseSec: number; slowStarts: number; avgResponseDelaySec: number | null };
    clarity: { avgConfidence: number | null; unclearWords: string[] };
  };
  scores: {
    fluency: number;
    pace: number;
    pauses: number;
    clarity: number | null;
    confidence: number;
    grammar: number | null;
    structure: number | null;
    overall: number;
  };
  practiseNext: string[];
  generatedAt: string;
  pronunciation?: PronunciationItem[];
  language?: LanguageFeedback | null;
}

export interface PronunciationItem {
  word: string;
  confidence: number;
  context: string;
}

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type EnglishLevel = "A2" | "B1" | "B2" | "C1";
export type ExplainLanguage = "en" | "ur" | "roman-ur";

export interface LevelPoint {
  level: EnglishLevel;
  at: string;
}

export interface Profile {
  goal: Goal | null;
  firstSpokenAt: string | null;
  englishLevel: EnglishLevel | null;
  levelSource: "placement" | "call" | "self" | null;
  levelUpdatedAt: string | null;
  explainIn: ExplainLanguage;
}

export interface Hint {
  starter: string;
  ideas: string[];
  phrases: string[];
  tip: string;
}

export interface Correction {
  original: string;
  corrected: string;
  explanation: string;
  type: "grammar" | "tense" | "article" | "preposition" | "word-choice" | "word-order" | "plural" | "other";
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

export class ApiError extends Error {
  constructor(public status: number, public code: string | null, message: string) {
    super(message);
  }
}

export const isNotFound = (e: unknown) => e instanceof ApiError && (e.status === 404 || e.status === 400);

export async function api<T>(path: string, opts: { token?: string | null; method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: opts.method ?? "GET",
    headers: {
      ...(opts.body ? { "content-type": "application/json" } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    if (typeof window === "undefined" && res.status >= 500) {
      console.error(JSON.stringify({ msg: "api request failed", path: path.split("?")[0], status: res.status, requestId: res.headers.get("x-request-id") }));
    }
    throw new ApiError(res.status, err?.error?.code ?? null, err?.error?.message ?? `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export interface RecordingInfo {
  mime: string;
  bytes: number;
  /** Where call time 0 falls in the audio, in seconds. */
  offsetSec: number;
  durationSec: number;
  savedAt: string;
  parts?: number;
}

export type MarkerKind = "filler" | "hedge" | "pause" | "slow-start" | "fast" | "grammar" | "strong";

export interface ReplayMarker {
  kind: MarkerKind;
  at: number;
  end?: number;
  label: string;
  detail?: string;
}

export interface Replay {
  recording: RecordingInfo | null;
  durationSec: number;
  segments: TranscriptSegment[];
  markers: ReplayMarker[];
}

/** Uploads or downloads raw bytes (call recordings). */
export async function apiBlob(path: string, opts: { token?: string | null; method?: "GET" | "PUT"; body?: Blob; signal?: AbortSignal } = {}): Promise<Blob> {
  const res = await fetch(`${API_URL}${path}`, {
    method: opts.method ?? "GET",
    headers: {
      ...(opts.body ? { "content-type": opts.body.type } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body,
    cache: "no-store",
    signal: opts.signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new ApiError(res.status, err?.error?.code ?? null, err?.error?.message ?? `Request failed (${res.status})`);
  }
  return res.blob();
}

export interface NotebookItem {
  id: string;
  kind: "grammar" | "words" | "pronunciation";
  original: string | null;
  corrected: string;
  detail: string;
  count: number;
  lastSeen: string;
  sessions: { id: string; title: string; completedAt: string }[];
}
