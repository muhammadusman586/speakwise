/**
 * Coding problems for the technical interview. The browser gets the public part
 * (statement, starter code, tests); only the interviewer sees the private notes.
 */

export interface ProblemTest {
  args: unknown[];
  expected: unknown;
}

export interface InterviewerNotes {
  /** The idea that unlocks a good solution. */
  insight: string;
  pitfalls: string[];
  /** Hints from gentle to specific. The interviewer climbs one rung at a time. */
  hintLadder: string[];
  /** The complexity a strong answer reaches. */
  optimal: string;
}

export interface Problem {
  id: string;
  title: string;
  difficulty: "easy" | "medium";
  functionName: string;
  statement: string;
  examples: { input: string; output: string; note?: string }[];
  starterCode: string;
  tests: ProblemTest[];
  /** How results are compared. "unordered" sorts arrays first. */
  compare?: "exact" | "unordered";
  notes: InterviewerNotes;
}

export const problems: Problem[] = [
  {
    id: "pair-sum",
    title: "Pair that adds up",
    difficulty: "easy",
    functionName: "pairSum",
    statement:
      "Given an array of numbers and a target, return the positions (indices) of the two different items that add up to the target. There is always exactly one answer.",
    examples: [
      { input: "nums = [3, 8, 11, 4], target = 12", output: "[1, 3]", note: "8 + 4 = 12" },
      { input: "nums = [5, 5], target = 10", output: "[0, 1]" },
    ],
    starterCode: "function pairSum(nums, target) {\n  \n}\n",
    tests: [
      { args: [[3, 8, 11, 4], 12], expected: [1, 3] },
      { args: [[5, 5], 10], expected: [0, 1] },
      { args: [[1, 2, 3, 9], 5], expected: [1, 2] },
      { args: [[-4, 7, 0, 10], 6], expected: [0, 3] },
      { args: [[2, 15, 6, 8, 1], 3], expected: [0, 4] },
    ],
    compare: "unordered",
    notes: {
      insight:
        "For each number, the partner needed is target minus that number. Keep a map from value to index of numbers already seen, and look for the partner before storing the current number.",
      pitfalls: [
        "Two nested loops work but take quadratic time; ask whether they can do better",
        "Storing the current number before checking can pair an item with itself",
        "Returning the values instead of the indices",
      ],
      hintLadder: [
        "If you are looking at 8 and the target is 12, which number are you hoping to find?",
        "What structure tells you in constant time whether you have already seen a value?",
        "Walk the array once: work out the partner, check the map, otherwise store the number with its index.",
      ],
      optimal: "One pass with a hash map: O(n) time, O(n) space.",
    },
  },
  {
    id: "balanced-brackets",
    title: "Balanced brackets",
    difficulty: "easy",
    functionName: "isBalanced",
    statement:
      "Given a string made only of the characters ( ) [ ] { }, return true if every opening bracket is closed by the same type of bracket in the right order, otherwise false.",
    examples: [
      { input: 's = "([]{})"', output: "true" },
      { input: 's = "(]"', output: "false" },
      { input: 's = "(("', output: "false" },
    ],
    starterCode: "function isBalanced(s) {\n  \n}\n",
    tests: [
      { args: ["([]{})"], expected: true },
      { args: ["(]"], expected: false },
      { args: ["(("], expected: false },
      { args: [""], expected: true },
      { args: ["{[()]}()"], expected: true },
      { args: ["([)]"], expected: false },
      { args: ["]"], expected: false },
    ],
    notes: {
      insight: "Push opening brackets on a stack; each closing bracket must match the top of the stack. At the end the stack must be empty.",
      pitfalls: [
        "Only counting brackets, which misses wrong order like ([)]",
        "Popping from an empty stack when the string starts with a closing bracket",
        "Forgetting to check the stack is empty at the end",
      ],
      hintLadder: [
        "When you see a closing bracket, which opening bracket must it match?",
        "Which data structure gives you the most recent item you added?",
        "Push openers; on a closer, pop and compare; at the end check nothing is left.",
      ],
      optimal: "A stack: O(n) time, O(n) space.",
    },
  },
  {
    id: "best-trade",
    title: "Best single trade",
    difficulty: "easy",
    functionName: "bestTrade",
    statement:
      "You get a list of daily prices. Buy on one day and sell on a later day. Return the largest profit you can make, or 0 if no profit is possible.",
    examples: [
      { input: "prices = [9, 3, 6, 1, 7, 4]", output: "6", note: "buy at 1, sell at 7" },
      { input: "prices = [8, 6, 5]", output: "0" },
    ],
    starterCode: "function bestTrade(prices) {\n  \n}\n",
    tests: [
      { args: [[9, 3, 6, 1, 7, 4]], expected: 6 },
      { args: [[8, 6, 5]], expected: 0 },
      { args: [[2, 4]], expected: 2 },
      { args: [[5]], expected: 0 },
      { args: [[3, 3, 5, 0, 0, 3, 1, 4]], expected: 4 },
    ],
    notes: {
      insight: "Walk the prices once, remembering the lowest price so far; the best profit is the largest gap between today's price and that lowest price.",
      pitfalls: [
        "Comparing every pair of days, which is quadratic",
        "Selling before buying by taking the global max minus the global min",
        "Returning a negative number instead of 0",
      ],
      hintLadder: [
        "If you sell today, which earlier day would you have wanted to buy on?",
        "What single value can you keep updated as you walk forward?",
        "Track the minimum price so far and the best profit so far in one loop.",
      ],
      optimal: "One pass: O(n) time, O(1) space.",
    },
  },
  {
    id: "first-unique",
    title: "First unique character",
    difficulty: "easy",
    functionName: "firstUnique",
    statement: "Given a string of lowercase letters, return the index of the first character that appears only once, or -1 if there is none.",
    examples: [
      { input: 's = "swiss"', output: "1", note: '"w" is the first letter that appears once' },
      { input: 's = "aabb"', output: "-1" },
    ],
    starterCode: "function firstUnique(s) {\n  \n}\n",
    tests: [
      { args: ["swiss"], expected: 1 },
      { args: ["aabb"], expected: -1 },
      { args: ["z"], expected: 0 },
      { args: ["loveleetcode"], expected: 2 },
      { args: ["abcabd"], expected: 2 },
    ],
    notes: {
      insight: "Count every character in one pass, then walk the string again and return the first index whose count is 1.",
      pitfalls: [
        "Using indexOf and lastIndexOf for every character, which is quadratic",
        "Returning the character instead of its index",
        "Returning the first character seen once so far in a single pass, before later repeats are known",
      ],
      hintLadder: [
        "How would you know a letter is unique before you have seen the whole string?",
        "What could you store about each letter in a first pass?",
        "Count letters in a map, then scan again and return the first index with a count of one.",
      ],
      optimal: "Two passes with a count map: O(n) time, O(1) extra space for a fixed alphabet.",
    },
  },
];

export function getProblem(id: string): Problem | undefined {
  return problems.find((p) => p.id === id);
}

export type PublicProblem = Omit<Problem, "notes">;

export const toPublicProblem = ({ notes: _notes, ...rest }: Problem): PublicProblem => rest;

/** Picks the problem the learner has seen least, so repeat calls rotate. */
export function pickProblem(seen: readonly string[], random = Math.random): Problem {
  const counts = new Map(problems.map((p) => [p.id, 0]));
  for (const id of seen) if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
  const least = Math.min(...counts.values());
  const pool = problems.filter((p) => counts.get(p.id) === least);
  return pool[Math.floor(random() * pool.length)]!;
}

/** What the interviewer privately knows about the problem, for its instructions. */
export function interviewerBrief(p: Problem): string {
  return (
    `The problem on the candidate's screen is "${p.title}". Function: ${p.functionName}. Statement: ${p.statement} ` +
    `Private notes, never read them out word for word: key insight: ${p.notes.insight} ` +
    `Common mistakes: ${p.notes.pitfalls.join("; ")}. ` +
    `Hint ladder, one rung at a time: ${p.notes.hintLadder.map((h, i) => `${i + 1}) ${h}`).join(" ")} ` +
    `A strong answer reaches: ${p.notes.optimal}`
  );
}
