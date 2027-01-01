import type { MentorProgress, MentorSuggestion } from "./api";

export function upNext(progress: MentorProgress | null, localSolved: string[], current: string): MentorSuggestion | null {
  if (!progress) return null;
  const suggestions = progress.suggestions ?? (progress.next ? [progress.next] : []);
  const solvedOnlyHere = (id: string) => localSolved.includes(id) && progress.problems.find((p) => p.problemId === id)?.status !== "solved";
  const next = suggestions.find((s) => !solvedOnlyHere(s.problemId));
  return next && next.problemId !== current ? next : null;
}
