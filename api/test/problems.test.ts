import { describe, expect, it } from "vitest";
import { pickProblem, problems, toPublicProblem } from "../src/modules/problems/data.js";

describe("coding problems", () => {
  it("each has tests, a starter with the function name, and a hint ladder", () => {
    for (const p of problems) {
      expect(p.tests.length).toBeGreaterThanOrEqual(4);
      expect(p.starterCode).toContain(`function ${p.functionName}(`);
      expect(p.notes.hintLadder.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps the interviewer notes private", () => {
    expect("notes" in toPublicProblem(problems[0]!)).toBe(false);
  });

  it("rotates to a problem the learner has seen least", () => {
    const seen = problems.slice(1).map((p) => p.id);
    expect(pickProblem(seen).id).toBe(problems[0]!.id);
    expect(pickProblem([], () => 0.999).id).toBe(problems.at(-1)!.id);
  });
});
