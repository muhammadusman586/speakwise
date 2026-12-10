export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export interface Scenario {
  id: string;
  title: string;
  aiRole: string;
  description: string;
  focusSkills: string[];
  defaultDurationMin: number;
}

export interface PracticeSession {
  id: string;
  scenarioId: string;
  targetRole: string;
  level: string;
  status: "created" | "in_progress" | "completed";
  createdAt: string;
  completedAt?: string;
  transcriptSegments?: number;
  report: Report | null;
}

export interface TranscriptSegment {
  speaker: "user" | "agent";
  text: string;
  start: number;
  end: number;
}

export interface Report {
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
}

/** Calls the Speakwise API. Pass a Clerk session token for routes that need a signed-in user. */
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
    throw new Error(err?.error?.message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}
