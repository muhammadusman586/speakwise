import { describe, expect, it } from "vitest";
import { MentorState, greetingInstructions, type MentorProblem } from "../src/mentor/state.js";
import { singleLine } from "../src/mentor/tools.js";

const problem = (id: string): MentorProblem => ({
  id,
  title: `Title ${id}`,
  difficulty: "easy",
  functionName: "f",
  statement: "Do the thing.",
  notes: { insight: "secret insight", pitfalls: ["a", "b"], hintLadder: ["q1", "q2", "q3"], optimal: "O(n)" },
});
const problems = [problem("one"), problem("two")];
const passing = { passed: 3, total: 3, results: [] };

function clock() {
  let t = 1_000_000;
  return { now: () => t, advance: (sec: number) => (t += sec * 1000) };
}

describe("mentor state", () => {
  it("starts on the requested problem, or the first one if it is unknown", () => {
    expect(new MentorState(problems, "two").problem.id).toBe("two");
    expect(new MentorState(problems, "nope").problem.id).toBe("one");
  });

  it("shows the problem, private notes, numbered code and the last run", () => {
    const s = new MentorState(problems, "one");
    s.updateEditor({ code: "function f() {\n  return 1;\n}", cursorLine: 2 });
    const block = s.contextBlock();
    expect(block).toContain("Title one");
    expect(block).toContain("secret insight");
    expect(block).toContain("  2|   return 1;");
    expect(block).toContain("cursor on line 2");
    expect(block).toContain("Tests not run yet.");
    expect(greetingInstructions(s)).toContain("Kai");
  });

  it("resets the run and nudges when the problem changes", () => {
    const c = clock();
    const s = new MentorState(problems, "one", c.now);
    s.updateEditor({ code: "x" });
    c.advance(40);
    expect(s.idleNudgeDue(true)).toBe(40);
    s.lastRun = passing;
    expect(s.switchProblem("two")).toBe(true);
    expect(s.lastRun).toBeNull();
    expect(s.nudgesThisProblem).toBe(0);
    expect(s.switchProblem("two")).toBe(false);
    expect(s.switchProblem("missing")).toBe(false);
  });

  it("follows the browser's problem in editor snapshots", () => {
    const s = new MentorState(problems, "one");
    s.updateEditor({ problemId: "two", code: "" });
    expect(s.problemId).toBe("two");
  });

  it("checks in once per quiet spell, at most three times per problem", () => {
    const c = clock();
    const s = new MentorState(problems, "one", c.now);
    expect(s.idleNudgeDue(true)).toBeNull(); // no editor yet
    s.updateEditor({ code: "a" });
    c.advance(20);
    expect(s.idleNudgeDue(true)).toBeNull();
    c.advance(20);
    expect(s.idleNudgeDue(false)).toBeNull(); // the learner is talking
    expect(s.idleNudgeDue(true)).toBe(40);
    c.advance(60);
    expect(s.idleNudgeDue(true)).toBeNull(); // same spell
    for (let i = 0; i < 2; i++) {
      s.activity();
      c.advance(40);
      expect(s.idleNudgeDue(true)).not.toBeNull();
    }
    s.activity();
    c.advance(40);
    expect(s.idleNudgeDue(true)).toBeNull(); // limit reached
  });

  it("typing resets the idle clock, moving the cursor does not", () => {
    const c = clock();
    const s = new MentorState(problems, "one", c.now);
    s.updateEditor({ code: "a" });
    c.advance(30);
    expect(s.updateEditor({ code: "a", cursorLine: 3 })).toBe(false);
    c.advance(10);
    expect(s.idleNudgeDue(true)).toBe(40);
    s.activity();
    c.advance(30);
    expect(s.updateEditor({ code: "ab" })).toBe(true);
    c.advance(10);
    expect(s.idleNudgeDue(true)).toBeNull();
  });

  it("stays quiet once the tests pass", () => {
    const c = clock();
    const s = new MentorState(problems, "one", c.now);
    s.updateEditor({ code: "a" });
    s.lastRun = passing;
    c.advance(100);
    expect(s.idleNudgeDue(true)).toBeNull();
  });
});

describe("mentor attempts", () => {
  it("reports a worked problem when the learner moves on, then starts fresh", () => {
    const c = clock();
    const s = new MentorState(problems, "one", c.now);
    const done: unknown[] = [];
    s.onAttemptDone = (a) => done.push(a);
    s.updateEditor({ code: "x" });
    s.recordRun({ passed: 1, total: 3, results: [] });
    s.linesDictated = 1;
    s.recordRun(passing);
    c.advance(120);
    s.switchProblem("two");
    expect(done).toEqual([
      { problemId: "one", solved: true, linesDictated: 1, checkIns: 0, testRuns: 2, bestPassed: 3, totalTests: 3, timeSec: 120 },
    ]);
    expect(s.lastRun).toBeNull();
    expect(s.testRuns).toBe(0);
  });

  it("skips problems that were only glanced at", () => {
    const c = clock();
    const s = new MentorState(problems, "one", c.now);
    const done: unknown[] = [];
    s.onAttemptDone = (a) => done.push(a);
    s.updateEditor({ code: "x" });
    c.advance(10);
    s.switchProblem("two");
    expect(done).toEqual([]);
    c.advance(60);
    expect(s.takeAttempt()).toMatchObject({ problemId: "two", solved: false, timeSec: 60 });
  });

  it("puts the learner's history in the context", () => {
    const s = new MentorState(problems, "one");
    s.history = { one: "They tried this one before." };
    expect(s.contextBlock()).toContain("Learner history: They tried this one before.");
  });
});

describe("dictated line", () => {
  it("keeps only the first real line", () => {
    expect(singleLine("\n  const seen = new Map();\n  for (;;) {}\n")).toBe("  const seen = new Map();");
    expect(singleLine("   \n")).toBe("");
    expect(singleLine("x".repeat(400))).toHaveLength(160);
  });
});
