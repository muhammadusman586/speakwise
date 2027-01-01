import type { Problem } from "../problems/data.js";
import type { MentorAttempt } from "./store.js";

export type ProblemStatus = "new" | "tried" | "solved";
/** How much help the best solve needed. */
export type HelpLevel = "own" | "check-ins" | "dictated";

export interface ProblemProgress {
  problemId: string;
  title: string;
  pattern: string;
  difficulty: Problem["difficulty"];
  status: ProblemStatus;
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
  suggestions: MentorSuggestion[];
}

const helpOf = (a: MentorAttempt): HelpLevel => (a.linesDictated > 0 ? "dictated" : a.checkIns > 0 ? "check-ins" : "own");
const helpRank: Record<HelpLevel, number> = { own: 0, "check-ins": 1, dictated: 2 };

export function buildProgress(problems: Problem[], attempts: MentorAttempt[]): MentorProgress {
  const rows: ProblemProgress[] = problems.map((p) => {
    const mine = attempts.filter((a) => a.problemId === p.id);
    const solves = mine.filter((a) => a.solved);
    const best = solves.reduce<HelpLevel | null>((acc, a) => {
      const h = helpOf(a);
      return acc === null || helpRank[h] < helpRank[acc] ? h : acc;
    }, null);
    return {
      problemId: p.id,
      title: p.title,
      pattern: p.pattern,
      difficulty: p.difficulty,
      status: solves.length ? "solved" : mine.length ? "tried" : "new",
      attempts: mine.length,
      bestPassed: Math.max(0, ...mine.map((a) => a.bestPassed)),
      totalTests: p.tests.length,
      help: best,
      bestTimeSec: solves.length ? Math.min(...solves.map((a) => a.timeSec)) : null,
      lastAt: mine[0]?.createdAt ?? null,
    };
  });

  const suggestions = suggestProblems(rows);
  return {
    solved: rows.filter((r) => r.status === "solved").length,
    total: rows.length,
    solvedOnOwn: rows.filter((r) => r.help === "own").length,
    patterns: rows.map((r) => ({ pattern: r.pattern, solved: r.status === "solved" })),
    problems: rows,
    next: suggestions[0] ?? null,
    suggestions,
  };
}

/**
 * What to try next: finish something started, then a new pattern in list order
 * (easy first), then redo a problem that needed a dictated line, without help.
 */
function suggestProblems(rows: ProblemProgress[]): MentorSuggestion[] {
  const suggest = (r: ProblemProgress, reason: string) => ({ problemId: r.problemId, title: r.title, pattern: r.pattern, reason });
  const tried = rows.filter((r) => r.status === "tried");
  const fresh = rows.filter((r) => r.status === "new").sort((a, b) => Number(a.difficulty === "medium") - Number(b.difficulty === "medium"));
  const helped = [...rows.filter((r) => r.help === "dictated"), ...rows.filter((r) => r.help === "check-ins")];
  return [
    ...tried.map((r) => suggest(r, `You got ${r.bestPassed} of ${r.totalTests} tests last time. Finish it.`)),
    ...fresh.map((r) => suggest(r, `A new pattern: ${r.pattern.toLowerCase()}.`)),
    ...helped.map((r) => suggest(r, "Solve it again, this time without help.")),
  ];
}

/** A short line for the mentor, so it knows what the learner has done before. */
export function historyBrief(progress: MentorProgress, problemId: string): string {
  const row = progress.problems.find((p) => p.problemId === problemId);
  const parts = [`The learner has solved ${progress.solved} of ${progress.total} problems.`];
  if (row && row.status === "solved") {
    const how = row.help === "own" ? "on their own" : row.help === "check-ins" ? "with some check-ins" : "with a dictated line";
    parts.push(`They solved this one before ${how}. Let them lead; ask for a cleaner or faster version if they finish quickly.`);
  } else if (row && row.status === "tried") {
    parts.push(`They tried this one before and passed ${row.bestPassed} of ${row.totalTests} tests. Ask what got in the way last time.`);
  } else {
    parts.push("This problem is new to them.");
  }
  const solvedPatterns = progress.problems.filter((p) => p.status === "solved").map((p) => p.pattern.toLowerCase());
  if (solvedPatterns.length) parts.push(`Patterns they have used: ${solvedPatterns.join(", ")}.`);
  return parts.join(" ");
}
