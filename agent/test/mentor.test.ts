import { describe, expect, it } from "vitest";
import { RPC_OPEN_PROBLEM, RPC_RUN_TESTS } from "../src/bridge.js";
import {
  MentorState,
  greetingInstructions,
  idleNudgeInstructions,
  problemOpenedInstructions,
  type MentorProblem,
} from "../src/mentor/state.js";
import { mentorTools, singleLine } from "../src/mentor/tools.js";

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

  it("forgets the old code, cursor and run when the problem changes", () => {
    const s = new MentorState(problems, "one");
    s.updateEditor({ problemId: "one", code: "const old = 1;\nold;", cursorLine: 2 });
    s.recordRun({ passed: 1, total: 3, results: [] });
    s.switchProblem("two");
    const opening = problemOpenedInstructions(s);
    expect(opening).toContain("Title two");
    expect(opening).not.toContain("old");
    expect(opening).toContain("cursor on line 1:");
    expect(opening).toContain("not visible yet");
    expect(opening).toContain("do not say the editor is empty");
    expect(opening).toContain("Tests not run yet.");
  });

  it("keeps the new code when a snapshot switches the problem", () => {
    const s = new MentorState(problems, "one");
    s.updateEditor({ problemId: "one", code: "const old = 1;" });
    s.updateEditor({ problemId: "two", code: "const fresh = 1;\nfresh;", cursorLine: 2 });
    s.switchProblem("two");
    expect(s.contextBlock()).toContain("const fresh = 1;");
    expect(s.cursorLine).toBe(2);
  });

  it("ignores a late snapshot of the problem just left, but lets the learner go back", () => {
    const c = clock();
    const s = new MentorState(problems, "one", c.now);
    const done: unknown[] = [];
    s.onAttemptDone = (a) => done.push(a);
    s.updateEditor({ problemId: "one", code: "const old = 1;" });
    c.advance(60);
    s.switchProblem("two");
    expect(s.updateEditor({ problemId: "one", code: "const old = 12;" })).toBe(false);
    expect(s.problemId).toBe("two");
    expect(s.code).toBe("");
    expect(done).toHaveLength(1);
    s.updateEditor({ problemId: "two", code: "const fresh = 1;" });
    expect(s.code).toBe("const fresh = 1;");
    s.switchProblem("one");
    s.updateEditor({ problemId: "one", code: "const old = 12;" });
    expect(s.code).toBe("const old = 12;");
    c.advance(3);
    s.updateEditor({ problemId: "two", code: "const fresh = 1;" });
    expect(s.problemId).toBe("two");
  });

  it("opens a problem through the tool without the old code, even if an old snapshot follows", async () => {
    const s = new MentorState(problems, "one");
    s.updateEditor({ problemId: "one", code: "const old = 1;" });
    const calls: string[] = [];
    const tool = mentorTools(s, async (method) => {
      calls.push(method);
      return "ok";
    }).find((t) => t.name === "open_problem")!;
    const answer = await tool.execute({ problem_id: "two" } as never, {} as never);
    s.updateEditor({ problemId: "one", code: "const old = 1;" });
    expect(calls).toEqual([RPC_OPEN_PROBLEM]);
    expect(answer).toContain("do not mention their code");
    expect(s.problemId).toBe("two");
    expect(s.contextBlock()).not.toContain("const old");
  });

  it("asks for a new, more concrete hint on later check-ins without saying they did not answer", () => {
    const c = clock();
    const s = new MentorState(problems, "one", c.now);
    s.updateEditor({ code: "a" });
    c.advance(40);
    expect(idleNudgeInstructions(s.idleNudgeDue(true)!, s)).not.toContain("earlier question");
    s.activity();
    c.advance(40);
    const second = idleNudgeInstructions(s.idleNudgeDue(true)!, s);
    expect(second).not.toContain("did not answer");
    expect(second).toContain("Do not repeat or rephrase an earlier question");
    expect(second).toContain("one rung further up the ladder");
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

describe("run_tests tool", () => {
  const runWith = async (run: object, during?: (s: MentorState) => void) => {
    const s = new MentorState(problems, "one");
    const methods: string[] = [];
    const tool = mentorTools(s, async (method) => {
      methods.push(method);
      during?.(s);
      return JSON.stringify(run);
    }).find((t) => t.name === "run_tests")!;
    const answer = await tool.execute({} as never, {} as never);
    expect(methods).toEqual([RPC_RUN_TESTS]);
    return { s, answer };
  };

  it("drops the result when the learner opened another problem during the run", async () => {
    const { s, answer } = await runWith({ ...passing, problemId: "one" }, (state) => state.switchProblem("two"));
    expect(answer).toContain("another problem");
    expect(answer).not.toContain("passed");
    expect(s.lastRun).toBeNull();
    expect(s.testRuns).toBe(0);
    expect(s.solvedThisProblem).toBe(false);
  });

  it.each([
    ["with the open problem's id", { problemId: "one" }],
    ["without an id", {}],
  ])("counts a run %s", async (_, id) => {
    const { s, answer } = await runWith({ ...passing, ...id });
    expect(answer).toContain("All 3 tests passed.");
    expect(s.testRuns).toBe(1);
    expect(s.solvedThisProblem).toBe(true);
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
