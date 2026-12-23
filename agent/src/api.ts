import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import type { Segment } from "./transcript.js";
import type { AttemptStats, MentorProblem } from "./mentor/state.js";

export interface SessionBrief {
  sessionId: string;
  scenario: { id: string; title: string; aiRole: string; durationMin: number };
  instructions: string;
  openingLine: string;
  elapsedSec?: number;
  recentTurns?: Pick<Segment, "speaker" | "text">[];
  englishLevel: string | null;
  /** Set for technical interviews. */
  problem?: { id: string; title: string; functionName: string; testCount: number } | null;
  /** Timed calls (the daily drill) wrap up and end at this point. */
  timeLimitSec?: number | null;
  focus?: string | null;
  voice?: { speechSpeed: number; minEndpointingDelayMs: number; maxEndpointingDelayMs: number };
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const requestId = randomUUID();
  const res = await fetch(`${config.API_URL}${path}`, {
    ...init,
    headers: { "content-type": "application/json", "x-agent-key": config.AGENT_API_KEY, "x-request-id": requestId, ...init.headers },
    signal: AbortSignal.timeout(10_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`${init.method ?? "GET"} ${path.split("?")[0]} failed with ${res.status}: ${JSON.stringify(body)} (request ${requestId})`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return body as T;
}

export const speakwiseApi = {
  start: (id: string) => call(`/api/agent/sessions/${id}/start`, { method: "POST" }),
  end: (id: string) => call(`/api/sessions/${id}/end`, { method: "POST" }),
  status: (id: string) => call<{ status: string }>(`/api/agent/sessions/${id}/status`),
  brief: (sessionId: string) => call<SessionBrief>(`/api/agent/sessions/${sessionId}`),
  appendTranscript: (sessionId: string, segments: Segment[], callStartMs: number) =>
    call(`/api/sessions/${sessionId}/transcript`, { method: "POST", body: JSON.stringify({ segments, callStartMs }) }),
  mentorProblems: () => call<{ problems: MentorProblem[] }>("/api/agent/mentor/problems"),
  mentorHistory: (userId: string) =>
    call<{ briefs: Record<string, string> }>(`/api/agent/mentor/history?userId=${encodeURIComponent(userId)}`),
  saveMentorAttempt: (attempt: AttemptStats & { userId: string }) =>
    call("/api/agent/mentor/attempts", { method: "POST", body: JSON.stringify(attempt) }),
  complete: (sessionId: string) => call(`/api/sessions/${sessionId}/complete`, { method: "POST" }),
};
