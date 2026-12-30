import { describe, expect, it } from "vitest";
import { EditorState, testRunInstructions, type TestRun } from "../src/editor.js";

const failing: TestRun = {
  passed: 1,
  total: 3,
  results: [
    { passed: true, input: "[1,2], 3", expected: "[0,1]", actual: "[0,1]" },
    { passed: false, input: "[5,5], 10", expected: "[0,1]", actual: "[0,0]" },
    { passed: false, input: "[1], 2", expected: "[]", actual: "", error: "x is undefined" },
  ],
};

describe("EditorState", () => {
  it("numbers the code lines and shows the cursor and last run", () => {
    const e = new EditorState("Pair that adds up");
    e.update("function f() {\n  return 1;\n}", 2);
    e.lastRun = failing;
    const block = e.contextBlock();
    expect(block).toContain("  2|   return 1;");
    expect(block).toContain("Cursor on line 2");
    expect(block).toContain("1 of 3 passed");
    expect(block).toContain("got [0,0]");
    expect(block).toContain("got an error: x is undefined");
  });

  it("says when the editor is empty and tests have not run", () => {
    const block = new EditorState("X").contextBlock();
    expect(block).toContain("still empty");
    expect(block).toContain("Tests not run yet");
  });

  it("tracks typing but not cursor moves", () => {
    let t = 1_000;
    const e = new EditorState("X", () => t);
    expect(e.secondsSinceEdit()).toBeNull();
    expect(e.update("a", 1)).toBe(true);
    t += 5_000;
    expect(e.update("a", 3)).toBe(false);
    expect(e.secondsSinceEdit()).toBe(5);
  });
});

describe("test run instructions", () => {
  it("celebrates then asks about complexity when everything passes", () => {
    expect(testRunInstructions({ passed: 3, total: 3, results: [] })).toMatch(/complexity/);
  });
  it("points at the first failure without the fix", () => {
    const text = testRunInstructions(failing);
    expect(text).toContain("[5,5], 10");
    expect(text).toMatch(/not the fix/);
  });
  it("handles code that does not run", () => {
    expect(testRunInstructions({ passed: 0, total: 3, results: [], fatalError: "Unexpected token" })).toContain("Unexpected token");
  });
});

import { IdleCheckIn } from "../src/editor.js";

describe("IdleCheckIn", () => {
  it("checks in once per quiet spell, up to the limit", () => {
    let t = 0;
    const w = new IdleCheckIn(45, () => t, 2);
    t = 44_000;
    expect(w.check(true)).toBeNull();
    t = 46_000;
    expect(w.check(false)).toBeNull();
    expect(w.check(true)).toBe(46);
    t = 200_000;
    expect(w.check(true)).toBeNull();
    w.activity();
    t += 50_000;
    expect(w.check(true)).toBe(50);
    w.activity();
    t += 50_000;
    expect(w.check(true)).toBeNull();
  });

  it("does not take its own check-in for activity", () => {
    let t = 46_000;
    const w = new IdleCheckIn(45, () => t);
    t += 46_000;
    expect(w.check(true)).toBe(46);
    w.interviewerSpoke();
    t += 100_000;
    expect(w.check(true)).toBeNull();
    w.activity();
    t += 30_000;
    w.interviewerSpoke();
    t += 30_000;
    expect(w.check(true)).toBeNull();
    t += 20_000;
    expect(w.check(true)).toBe(50);
  });
});
