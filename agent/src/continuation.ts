import type { SessionBrief } from "./api.js";

/** Use the same origin for speech, recording sync and the drill deadline. */
export function prepareCall(brief: SessionBrief, nowMs: number) {
  const turns = brief.recentTurns ?? [];
  const elapsed = brief.elapsedSec ?? 0;
  const resuming = turns.length > 0 || elapsed > 0;
  return {
    callStartMs: nowMs - elapsed * 1000,
    brief: resuming ? { ...brief, openingLine: "Welcome back. Let's continue where we left off." } : brief,
    // Keep learner speech in the user role, separate from coach instructions.
    messages: turns.map(({ speaker, text }) => ({
      role: speaker === "user" ? "user" as const : "assistant" as const,
      content: text,
    })),
  };
}
