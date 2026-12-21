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

/** Reference answers, to prove each problem's expected outputs are right. */
const reference: Record<string, (...args: never[]) => unknown> = {
  pairSum: (nums: number[], target: number) => {
    const seen = new Map<number, number>();
    for (let i = 0; i < nums.length; i++) {
      if (seen.has(target - nums[i]!)) return [seen.get(target - nums[i]!), i];
      seen.set(nums[i]!, i);
    }
  },
  isBalanced: (s: string) => {
    const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
    const stack: string[] = [];
    for (const c of s) {
      if (!pairs[c]) stack.push(c);
      else if (stack.pop() !== pairs[c]) return false;
    }
    return stack.length === 0;
  },
  bestTrade: (prices: number[]) => {
    let low = Infinity;
    let best = 0;
    for (const p of prices) {
      low = Math.min(low, p);
      best = Math.max(best, p - low);
    }
    return best;
  },
  firstUnique: (s: string) => {
    const count = new Map<string, number>();
    for (const c of s) count.set(c, (count.get(c) ?? 0) + 1);
    return [...s].findIndex((c) => count.get(c) === 1);
  },
  stairWays: (n: number) => {
    let [a, b] = [1, 1];
    for (let i = 1; i < n; i++) [a, b] = [b, a + b];
    return b;
  },
  longestUniqueRun: (s: string) => {
    const last = new Map<string, number>();
    let start = 0;
    let best = 0;
    [...s].forEach((c, i) => {
      if ((last.get(c) ?? -1) >= start) start = last.get(c)! + 1;
      last.set(c, i);
      best = Math.max(best, i - start + 1);
    });
    return best;
  },
  mergeMeetings: (meetings: number[][]) => {
    const out: number[][] = [];
    for (const [s, e] of [...meetings].sort((a, b) => a[0]! - b[0]!)) {
      const top = out.at(-1);
      if (top && s! <= top[1]!) top[1] = Math.max(top[1]!, e!);
      else out.push([s!, e!]);
    }
    return out;
  },
};

describe("problem test data", () => {
  for (const p of problems) {
    it(`${p.title}: a correct answer passes every test`, () => {
      const solve = reference[p.functionName];
      expect(solve, `no reference answer for ${p.functionName}`).toBeDefined();
      for (const t of p.tests) {
        let got = (solve as (...a: unknown[]) => unknown)(...structuredClone(t.args));
        let want = t.expected;
        if (p.compare === "unordered") [got, want] = [[...(got as number[])].sort(), [...(want as number[])].sort()];
        expect(got).toEqual(want);
      }
    });
  }
});
