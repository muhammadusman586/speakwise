import { describe, expect, it } from "vitest";
import { buildProgress } from "../src/modules/mentor/progress.js";
import type { MentorAttempt } from "../src/modules/mentor/store.js";
import { problems } from "../src/modules/problems/data.js";

const attempt = (problemId: string, over: Partial<MentorAttempt> = {}): MentorAttempt => ({
  id: `${problemId}-1`,
  userId: "user_alice",
  problemId,
  solved: false,
  linesDictated: 0,
  checkIns: 0,
  testRuns: 1,
  bestPassed: 2,
  totalTests: 5,
  timeSec: 300,
  createdAt: "2026-12-01T10:00:00.000Z",
  ...over,
});
const testsIn = (problemId: string) => problems.find((p) => p.id === problemId)!.tests.length;
const solved = (problemId: string, over: Partial<MentorAttempt> = {}) => attempt(problemId, { solved: true, bestPassed: 5, ...over });

describe("mentor suggestions", () => {
  it("finishes tried problems, then offers new ones easy first, then repeats helped ones", () => {
    const progress = buildProgress(problems, [
      solved("pair-sum", { checkIns: 1 }),
      solved("balanced-brackets", { linesDictated: 1 }),
      solved("best-trade"),
      attempt("merge-meetings"),
      attempt("stair-ways"),
    ]);
    expect(progress.suggestions.map((s) => [s.problemId, s.reason])).toEqual([
      ["stair-ways", `You got 2 of ${testsIn("stair-ways")} tests last time. Finish it.`],
      ["merge-meetings", `You got 2 of ${testsIn("merge-meetings")} tests last time. Finish it.`],
      ["first-unique", "A new pattern: counting."],
      ["longest-unique-run", "A new pattern: sliding window."],
      ["balanced-brackets", "Solve it again, this time without help."],
      ["pair-sum", "Solve it again, this time without help."],
    ]);
  });

  it("puts easy new problems before medium ones, whatever the list order", () => {
    const { suggestions } = buildProgress([...problems].reverse(), []);
    const difficulties = suggestions.map((s) => problems.find((p) => p.id === s.problemId)!.difficulty);
    expect(difficulties).toEqual([...difficulties].sort());
    expect(suggestions).toHaveLength(problems.length);
  });

  it("keeps next as the first suggestion, or null when nothing is left", () => {
    const started = buildProgress(problems, [attempt("stair-ways")]);
    expect(started.next).toEqual(started.suggestions[0]);
    const done = buildProgress(
      problems,
      problems.map((p) => solved(p.id)),
    );
    expect(done.suggestions).toEqual([]);
    expect(done.next).toBeNull();
  });
});
